import { appConfig } from '@/core/config/env'
import { NetworkError } from '@/core/errors/AppError'
import { createLogger } from '@/core/logger/logger'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'

export interface HttpRequestConfig {
  url: string
  method?: HttpMethod
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
  timeoutMs?: number
  retries?: number
  signal?: AbortSignal
}

export interface HttpResponse<T> {
  data: T
  status: number
  headers: Headers
}

export type RequestInterceptor = (
  config: Required<Pick<HttpRequestConfig, 'url' | 'method'>> & HttpRequestConfig,
) => HttpRequestConfig | Promise<HttpRequestConfig>

export type ResponseInterceptor = <T>(
  response: HttpResponse<T>,
) => HttpResponse<T> | Promise<HttpResponse<T>>

export interface HttpClientOptions {
  baseURL?: string
  timeoutMs?: number
  defaultHeaders?: Record<string, string>
  retries?: number
  fetchImpl?: typeof fetch
  requestInterceptors?: RequestInterceptor[]
  responseInterceptors?: ResponseInterceptor[]
}

const httpLogger = createLogger('http')
const IDEMPOTENT_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD'])

function buildUrl(
  baseURL: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): string {
  const isAbsolute = /^https?:\/\//i.test(path)
  const normalizedBase = baseURL.endsWith('/') ? baseURL.slice(0, -1) : baseURL
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const rawUrl = isAbsolute ? path : `${normalizedBase}${normalizedPath}`

  if (!query) {
    return rawUrl
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value))
    }
  }
  const qs = params.toString()
  if (!qs) {
    return rawUrl
  }
  return rawUrl.includes('?') ? `${rawUrl}&${qs}` : `${rawUrl}?${qs}`
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return response.json()
  }
  return response.text()
}

function shouldRetry(method: HttpMethod, statusCode?: number): boolean {
  if (!IDEMPOTENT_METHODS.has(method)) {
    return false
  }
  if (statusCode === undefined) {
    return true
  }
  return statusCode === 429 || statusCode >= 500
}

/**
 * 企业级轻量 HTTP 客户端：支持拦截器、超时中止、幂等重试与统一错误归一化。
 */
export function createHttpClient(options: HttpClientOptions = {}) {
  const baseURL = options.baseURL ?? appConfig.apiBaseUrl
  const defaultTimeout = options.timeoutMs ?? appConfig.apiTimeoutMs
  const defaultRetries = options.retries ?? 1
  const fetchFn = options.fetchImpl ?? fetch
  const requestInterceptors = [...(options.requestInterceptors ?? [])]
  const responseInterceptors = [...(options.responseInterceptors ?? [])]

  async function request<T>(rawConfig: HttpRequestConfig): Promise<HttpResponse<T>> {
    let config: Required<Pick<HttpRequestConfig, 'url' | 'method'>> & HttpRequestConfig = {
      ...rawConfig,
      method: rawConfig.method ?? 'GET',
    }

    for (const interceptor of requestInterceptors) {
      config = {
        ...config,
        ...(await interceptor(config)),
      }
    }

    const maxRetries = config.retries ?? defaultRetries
    const timeoutMs = config.timeoutMs ?? defaultTimeout
    const targetUrl = buildUrl(baseURL, config.url, config.query)

    let attempt = 0
    while (true) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      const onExternalAbort = () => controller.abort()
      config.signal?.addEventListener('abort', onExternalAbort, { once: true })

      try {
        const headers: Record<string, string> = {
          Accept: 'application/json',
          ...options.defaultHeaders,
          ...config.headers,
        }

        let bodyPayload: BodyInit | undefined
        if (config.body !== undefined) {
          if (typeof config.body === 'string' || config.body instanceof FormData) {
            bodyPayload = config.body
          } else {
            headers['Content-Type'] = headers['Content-Type'] ?? 'application/json'
            bodyPayload = JSON.stringify(config.body)
          }
        }

        const res = await fetchFn(targetUrl, {
          method: config.method,
          headers,
          body: bodyPayload,
          signal: controller.signal,
        })

        const data = (await parseResponseBody(res)) as T

        if (!res.ok) {
          const httpError = new NetworkError(
            `HTTP ${res.status}: ${res.statusText || 'Request failed'}`,
            {
              code: 'HTTP_ERROR',
              statusCode: res.status,
              context: { url: targetUrl, method: config.method, response: data },
            },
          )
          if (attempt < maxRetries && shouldRetry(config.method, res.status)) {
            attempt++
            httpLogger.warn('Retrying HTTP request after server error', {
              url: targetUrl,
              status: res.status,
              attempt,
            })
            continue
          }
          throw httpError
        }

        let wrapped: HttpResponse<T> = {
          data,
          status: res.status,
          headers: res.headers,
        }
        for (const interceptor of responseInterceptors) {
          wrapped = await interceptor(wrapped)
        }
        return wrapped
      } catch (error) {
        if (error instanceof NetworkError) {
          throw error
        }

        const isAbort = error instanceof DOMException && error.name === 'AbortError'
        const normalized = new NetworkError(
          isAbort ? `请求超时 (${timeoutMs}ms)` : '网络请求失败',
          {
            code: isAbort ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR',
            cause: error,
            context: { url: targetUrl, method: config.method },
          },
        )

        if (!isAbort && attempt < maxRetries && shouldRetry(config.method)) {
          attempt++
          httpLogger.warn('Retrying HTTP request after network failure', {
            url: targetUrl,
            attempt,
          })
          continue
        }
        throw normalized
      } finally {
        clearTimeout(timer)
        config.signal?.removeEventListener('abort', onExternalAbort)
      }
    }
  }

  return {
    request,
    get: <T>(url: string, config?: Omit<HttpRequestConfig, 'url' | 'method'>) =>
      request<T>({ ...config, url, method: 'GET' }),
    post: <T>(
      url: string,
      body?: unknown,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'body'>,
    ) => request<T>({ ...config, url, method: 'POST', body }),
    put: <T>(
      url: string,
      body?: unknown,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'body'>,
    ) => request<T>({ ...config, url, method: 'PUT', body }),
    delete: <T>(url: string, config?: Omit<HttpRequestConfig, 'url' | 'method'>) =>
      request<T>({ ...config, url, method: 'DELETE' }),
  }
}

export const httpClient = createHttpClient()
