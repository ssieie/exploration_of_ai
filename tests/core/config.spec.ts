import { describe, expect, it } from 'vitest'
import { parseAppConfig } from '@/core/config/env'

describe('parseAppConfig', () => {
  it('uses safe defaults when environment variables are omitted', () => {
    const config = parseAppConfig({}, '1.2.3')
    expect(config.appTitle).toBe('微光 · Demo Lab')
    expect(config.appVersion).toBe('1.2.3')
    expect(config.env).toBe('development')
    expect(config.logLevel).toBe('debug')
    expect(config.apiBaseUrl).toBe('/api')
    expect(config.apiTimeoutMs).toBe(10000)
    expect(config.enableDevtools).toBe(true)
    expect(config.isProd).toBe(false)
    expect(config.isDev).toBe(true)
  })

  it('applies production defaults and validates invalid overrides', () => {
    const config = parseAppConfig({
      VITE_APP_ENV: 'production',
      VITE_API_TIMEOUT_MS: '-5',
      VITE_APP_LOG_LEVEL: 'invalid-level',
      VITE_API_BASE_URL: 'https://api.example.com',
    })

    expect(config.env).toBe('production')
    expect(config.isProd).toBe(true)
    expect(config.logLevel).toBe('warn')
    expect(config.apiTimeoutMs).toBe(10000)
    expect(config.apiBaseUrl).toBe('https://api.example.com')
    expect(config.enableDevtools).toBe(false)
  })
})
