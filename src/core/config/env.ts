export type AppEnvName = 'development' | 'staging' | 'production' | 'test'
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent'

export interface AppConfig {
  readonly appTitle: string
  readonly appVersion: string
  readonly env: AppEnvName
  readonly logLevel: LogLevel
  readonly apiBaseUrl: string
  readonly apiTimeoutMs: number
  readonly enableDevtools: boolean
  readonly isProd: boolean
  readonly isDev: boolean
}

const VALID_ENVS: ReadonlySet<string> = new Set(['development', 'staging', 'production', 'test'])
const VALID_LOG_LEVELS: ReadonlySet<string> = new Set(['debug', 'info', 'warn', 'error', 'silent'])

export function parseAppConfig(
  rawEnv: Record<string, string | boolean | undefined>,
  version = '0.1.0',
): AppConfig {
  const envRaw = String(rawEnv.VITE_APP_ENV ?? rawEnv.MODE ?? 'development')
  const env: AppEnvName = VALID_ENVS.has(envRaw) ? (envRaw as AppEnvName) : 'development'

  const defaultLogLevel: LogLevel = env === 'production' ? 'warn' : 'debug'
  const logLevelRaw = String(rawEnv.VITE_APP_LOG_LEVEL ?? defaultLogLevel)
  const logLevel: LogLevel = VALID_LOG_LEVELS.has(logLevelRaw)
    ? (logLevelRaw as LogLevel)
    : defaultLogLevel

  const timeoutParsed = Number(rawEnv.VITE_API_TIMEOUT_MS ?? 10000)
  const apiTimeoutMs = Number.isFinite(timeoutParsed) && timeoutParsed > 0 ? timeoutParsed : 10000

  const apiBaseUrl = String(rawEnv.VITE_API_BASE_URL ?? '/api').trim() || '/api'
  const appTitle = String(rawEnv.VITE_APP_TITLE ?? '微光 · Demo Lab').trim() || '微光 · Demo Lab'
  const enableDevtools =
    rawEnv.VITE_ENABLE_DEVTOOLS !== undefined
      ? String(rawEnv.VITE_ENABLE_DEVTOOLS) === 'true'
      : env !== 'production'

  return Object.freeze({
    appTitle,
    appVersion: version,
    env,
    logLevel,
    apiBaseUrl,
    apiTimeoutMs,
    enableDevtools,
    isProd: env === 'production',
    isDev: env === 'development',
  })
}

export const appConfig: AppConfig = parseAppConfig(
  import.meta.env as unknown as Record<string, string | boolean | undefined>,
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0',
)
