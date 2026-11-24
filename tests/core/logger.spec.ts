import { describe, expect, it } from 'vitest'
import { createLogger, type LogEntry } from '@/core/logger/logger'

describe('createLogger', () => {
  it('filters log entries below configured minimum level', () => {
    const entries: LogEntry[] = []
    const logger = createLogger('auth', {
      minLevel: 'warn',
      sink: (entry) => entries.push(entry),
    })

    logger.debug('debug msg')
    logger.info('info msg')
    logger.warn('warn msg', { attempt: 1 })
    logger.error('error msg', { code: 'E500' })

    expect(entries).toHaveLength(2)
    expect(entries[0]).toMatchObject({
      level: 'warn',
      scope: 'auth',
      message: 'warn msg',
      context: { attempt: 1 },
    })
    expect(entries[1]).toMatchObject({
      level: 'error',
      scope: 'auth',
      message: 'error msg',
      context: { code: 'E500' },
    })
  })

  it('creates scoped child loggers preserving sink and level', () => {
    const entries: LogEntry[] = []
    const parent = createLogger('core', {
      minLevel: 'info',
      sink: (entry) => entries.push(entry),
    })

    const child = parent.child('router')
    child.debug('ignored')
    child.info('navigated')

    expect(entries).toHaveLength(1)
    expect(entries[0]?.scope).toBe('core:router')
    expect(entries[0]?.message).toBe('navigated')
  })
})
