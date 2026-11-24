export type ErrorCode =
  | 'UNKNOWN_ERROR'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'HTTP_ERROR'
  | 'REGISTRY_ERROR'

export interface AppErrorOptions {
  code?: ErrorCode
  cause?: unknown
  context?: Record<string, unknown>
  recoverable?: boolean
  statusCode?: number
}

/**
 * 统一应用异常基类，携带结构化错误码、上下文及可恢复标识。
 */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly context?: Record<string, unknown>
  readonly recoverable: boolean
  readonly statusCode?: number
  readonly timestamp: string

  constructor(message: string, options: AppErrorOptions = {}) {
    super(message, { cause: options.cause })
    this.name = new.target.name
    this.code = options.code ?? 'UNKNOWN_ERROR'
    this.context = options.context
    this.recoverable = options.recoverable ?? true
    this.statusCode = options.statusCode
    this.timestamp = new Date().toISOString()
  }
}

export class ValidationError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, { code: 'VALIDATION_ERROR', context, recoverable: true })
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, { code: 'NOT_FOUND', context, recoverable: true, statusCode: 404 })
  }
}

export class NetworkError extends AppError {
  constructor(
    message: string,
    options: Omit<AppErrorOptions, 'code'> & {
      code?: 'NETWORK_ERROR' | 'TIMEOUT_ERROR' | 'HTTP_ERROR'
    } = {},
  ) {
    super(message, {
      ...options,
      code: options.code ?? 'NETWORK_ERROR',
      recoverable: options.recoverable ?? true,
    })
  }
}

export class RegistryError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, { code: 'REGISTRY_ERROR', context, recoverable: false })
  }
}

export function normalizeError(error: unknown, fallbackMessage = '发生未知错误'): AppError {
  if (error instanceof AppError) {
    return error
  }
  if (error instanceof Error) {
    return new AppError(error.message || fallbackMessage, {
      code: 'UNKNOWN_ERROR',
      cause: error,
    })
  }
  if (typeof error === 'string' && error.trim()) {
    return new AppError(error, { code: 'UNKNOWN_ERROR' })
  }
  return new AppError(fallbackMessage, {
    code: 'UNKNOWN_ERROR',
    context: { raw: error },
  })
}
