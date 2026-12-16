import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveAuth } from './auth'

describe('resolveAuth', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    delete process.env.NEWSJACK_API_KEY
    delete process.env.NEWSJACK_API_BASE
    delete process.env.NEWSJACK_ENV_FILE
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it('uses explicit options when supplied', () => {
    const auth = resolveAuth({
      apiKey: 'nj_ak_custom_flag',
      baseUrl: 'http://localhost:4000/api',
    })
    expect(auth.apiKey).toBe('nj_ak_custom_flag')
    expect(auth.baseUrl).toBe('http://localhost:4000/api')
  })

  it('reads from process.env when available', () => {
    process.env.NEWSJACK_API_KEY = 'nj_ak_env_key'
    process.env.NEWSJACK_API_BASE = 'https://custom.newsjack.cc/api'

    const auth = resolveAuth()
    expect(auth.apiKey).toBe('nj_ak_env_key')
    expect(auth.baseUrl).toBe('https://custom.newsjack.cc/api')
  })

  it('falls back to default baseUrl when none is provided', () => {
    const auth = resolveAuth()
    expect(auth.apiKey).toBeUndefined()
    expect(auth.baseUrl).toBe('https://newsjack.cc/api')
  })
})
