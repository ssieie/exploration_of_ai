/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_APP_TITLE?: string
  readonly VITE_APP_ENV?: 'development' | 'staging' | 'production' | 'test'
  readonly VITE_APP_LOG_LEVEL?: 'debug' | 'info' | 'warn' | 'error' | 'silent'
  readonly VITE_API_BASE_URL?: string
  readonly VITE_API_TIMEOUT_MS?: string
  readonly VITE_ENABLE_DEVTOOLS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
