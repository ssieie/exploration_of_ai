import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '@/core/errors/AppError'
import { createHttpClient } from '@/core/http/httpClient'

describe('createHttpClient', () => {
  it('builds URL with query parameters and applies request/response interceptors', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      expect(input).toBe('https://example.test/api/demos?tag=visual')
      expect((init?.headers as Record<string, string>)['X-Trace']).toBe('trace-1')
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    const client = createHttpClient({
      baseURL: 'https://example.test/api',
      fetchImpl: fetchMock,
      requestInterceptors: [
        (cfg) => ({
          ...cfg,
          headers: { ...cfg.headers, 'X-Trace': 'trace-1' },
        }),
      ],
      responseInterceptors: [
        (res) => ({
          ...res,
          data: { ...(res.data as Record<string, unknown>), intercepted: true } as never,
        }),
      ],
    })

    const response = await client.get<{ ok: boolean; intercepted: boolean }>('/demos', {
      query: { tag: 'visual', empty: undefined },
    })

    expect(response.status).toBe(200)
    expect(response.data).toEqual({ ok: true, intercepted: true })
  })

  it('retries idempotent GET requests on 5xx and succeeds', async () => {
    let calls = 0
    const fetchMock = vi.fn<typeof fetch>(async () => {
      calls++
      if (calls === 1) {
        return new Response(JSON.stringify({ error: 'temporary' }), {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ recovered: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    const client = createHttpClient({
      baseURL: 'https://example.test',
      retries: 1,
      fetchImpl: fetchMock,
    })

    const res = await client.get<{ recovered: boolean }>('/health')
    expect(calls).toBe(2)
    expect(res.data.recovered).toBe(true)
  })

  it('does not retry non-idempotent POST requests and normalizes HTTP errors', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ message: 'bad payload' }), {
          status: 400,
          statusText: 'Bad Request',
          headers: { 'content-type': 'application/json' },
        }),
    )

    const client = createHttpClient({
      baseURL: 'https://example.test',
      retries: 2,
      fetchImpl: fetchMock,
    })

    await expect(client.post('/items', { name: '' })).rejects.toBeInstanceOf(NetworkError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
