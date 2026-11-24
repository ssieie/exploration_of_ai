import type { App } from 'vue'
import { type AppError, normalizeError } from '@/core/errors/AppError'
import { createLogger } from '@/core/logger/logger'

export type ErrorReporter = (error: AppError, source: string) => void

const errorLogger = createLogger('error-boundary')

export interface GlobalErrorHandlerOptions {
  onError?: ErrorReporter
}

/**
 * 注册 Vue 渲染异常、未捕获脚本异常与未处理 Promise 拒绝的全局观测通道。
 */
export function installGlobalErrorHandlers(
  app: App,
  options: GlobalErrorHandlerOptions = {},
): () => void {
  const report = (rawError: unknown, source: string, extra?: Record<string, unknown>) => {
    const normalized = normalizeError(rawError)
    errorLogger.error(normalized.message, {
      code: normalized.code,
      source,
      recoverable: normalized.recoverable,
      ...normalized.context,
      ...extra,
    })
    options.onError?.(normalized, source)
  }

  app.config.errorHandler = (err, instance, info) => {
    report(err, 'vue', {
      component: instance?.$options?.name ?? instance?.$options?.__name ?? 'AnonymousComponent',
      lifecycleInfo: info,
    })
  }

  const onWindowError = (event: ErrorEvent) => {
    report(event.error ?? event.message, 'window.error', {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    })
  }

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    report(event.reason, 'window.unhandledrejection')
  }

  window.addEventListener('error', onWindowError)
  window.addEventListener('unhandledrejection', onUnhandledRejection)

  return () => {
    window.removeEventListener('error', onWindowError)
    window.removeEventListener('unhandledrejection', onUnhandledRejection)
  }
}
