import { describe, it, expect, vi, afterEach } from 'vitest'
import { GET } from './route'

function callGet(query: string) {
  return GET(new Request(`http://localhost/api/sentry-test${query}`, { method: 'GET' }))
}

describe('GET /api/sentry-test', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is 404 when SENTRY_TEST_KEY is unset, even with a key supplied', () => {
    vi.stubEnv('SENTRY_TEST_KEY', '')
    expect(callGet('?key=anything').status).toBe(404)
  })

  it('is 404 when no key is supplied', () => {
    vi.stubEnv('SENTRY_TEST_KEY', 'let-me-in')
    expect(callGet('').status).toBe(404)
  })

  it('is 404 for a wrong key of the same length', () => {
    vi.stubEnv('SENTRY_TEST_KEY', 'let-me-in')
    expect(callGet('?key=let-me-ou').status).toBe(404)
  })

  it('is 404 for a wrong key of a different length', () => {
    vi.stubEnv('SENTRY_TEST_KEY', 'let-me-in')
    expect(callGet('?key=let').status).toBe(404)
  })

  it('throws for the correct key, so Next reports it through onRequestError', () => {
    vi.stubEnv('SENTRY_TEST_KEY', 'let-me-in')
    expect(() => callGet('?key=let-me-in')).toThrow(/deliberate throw/)
  })
})
