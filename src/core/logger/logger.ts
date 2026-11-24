import { appConfig, type LogLevel } from '@/core/config/env'

export interface LogEntry {
  readonly level: Exclude<LogLevel, 'silent'>
  readonly scope: string
  readonly message: string
  readonly timestamp: string
  readonly context?: Record<string, unknown>
}

export type LogSink = (entry: LogEntry) => void

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void
  info(message: string, context?: Record<string, unknown>): void
  warn(message: string, context?: Record<string, unknown>): void
  error(message: string, context?: Record<string, unknown>): void
  child(subScope: string): Logger
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
}

const defaultConsoleSink: LogSink = (entry) => {
  const prefix = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.scope}]`
  const payload = entry.context ? [prefix, entry.message, entry.context] : [prefix, entry.message]

  switch (entry.level) {
    case 'debug':
      console.debug(...payload)
      break
    case 'info':
      console.info(...payload)
      break
    case 'warn':
      console.warn(...payload)
      break
    case 'error':
      console.error(...payload)
      break
  }
}

export interface CreateLoggerOptions {
  minLevel?: LogLevel
  sink?: LogSink
}

export function createLogger(scope: string, options: CreateLoggerOptions = {}): Logger {
  const minLevel = options.minLevel ?? appConfig.logLevel
  const sink = options.sink ?? defaultConsoleSink

  function emit(
    level: Exclude<LogLevel, 'silent'>,
    message: string,
    context?: Record<string, unknown>,
  ): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minLevel]) {
      return
    }
    sink({
      level,
      scope,
      message,
      timestamp: new Date().toISOString(),
      context,
    })
  }

  return {
    debug: (message, context) => emit('debug', message, context),
    info: (message, context) => emit('info', message, context),
    warn: (message, context) => emit('warn', message, context),
    error: (message, context) => emit('error', message, context),
    child: (subScope) => createLogger(`${scope}:${subScope}`, { minLevel, sink }),
  }
}

export const rootLogger = createLogger('app')
