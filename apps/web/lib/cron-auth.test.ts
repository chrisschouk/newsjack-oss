import { describe, expect, it, vi } from 'vitest'
import { requireCronAuth } from './cron-auth'

function request(authorization?: string): Request {
  return new Request('https://newsjack.cc/api/cron/example', {
    headers: authorization ? { authorization } : undefined,
  })
}

describe('requireCronAuth', () => {
  it('fails closed when the secret is absent', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const response = requireCronAuth(request(), {})

    expect(response?.status).toBe(503)
    expect(await response?.json()).toEqual({ error: 'Cron authentication is not configured.' })
    consoleError.mockRestore()
  })

  it('rejects a missing or incorrect bearer token', () => {
    expect(requireCronAuth(request(), { CRON_SECRET: 'expected' })?.status).toBe(401)
    expect(requireCronAuth(request('Bearer wrong'), { CRON_SECRET: 'expected' })?.status).toBe(401)
  })

  it('accepts the configured bearer token', () => {
    expect(requireCronAuth(request('Bearer expected'), { CRON_SECRET: 'expected' })).toBeNull()
  })
})
