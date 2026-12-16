import { describe, expect, it, vi } from 'vitest'
import { isExpiringSoon, parseAuthConfig, refreshSession } from './session'

function jwtExpiringAt(expSeconds: number): string {
  const payload = btoa(JSON.stringify({ exp: expSeconds, sub: 'user-1' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return `header.${payload}.signature`
}

const config = { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' }

function respond(status: number, body: unknown): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as typeof fetch
}

describe('isExpiringSoon', () => {
  const now = 1_800_000_000_000

  it('treats a token expiring within a minute as due for renewal', () => {
    expect(isExpiringSoon(jwtExpiringAt(now / 1000 + 30), now)).toBe(true)
    expect(isExpiringSoon(jwtExpiringAt(now / 1000 - 10), now)).toBe(true)
  })

  it('leaves a token with time to run alone', () => {
    expect(isExpiringSoon(jwtExpiringAt(now / 1000 + 3600), now)).toBe(false)
  })

  it('leaves an unreadable token to the server to judge', () => {
    expect(isExpiringSoon('not-a-jwt', now)).toBe(false)
  })
})

describe('parseAuthConfig', () => {
  it('accepts an https Supabase origin and a key', () => {
    expect(
      parseAuthConfig({ supabaseUrl: 'https://x.supabase.co/', supabaseAnonKey: 'k' })
    ).toEqual({ supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' })
  })

  it('rejects sessions handed over before 1.2.0, which carry no config', () => {
    expect(parseAuthConfig({ accessToken: 'a', refreshToken: 'r' })).toBeNull()
    expect(parseAuthConfig(null)).toBeNull()
  })

  it('rejects plain http outside localhost', () => {
    expect(parseAuthConfig({ supabaseUrl: 'http://evil.test', supabaseAnonKey: 'k' })).toBeNull()
    expect(
      parseAuthConfig({ supabaseUrl: 'http://127.0.0.1:54321', supabaseAnonKey: 'k' })
    ).not.toBeNull()
  })
})

describe('refreshSession', () => {
  it('returns the rotated pair on success', async () => {
    const fetchImpl = respond(200, { access_token: 'new-access', refresh_token: 'new-refresh' })
    const result = await refreshSession(config, 'old-refresh', fetchImpl)

    expect(result).toEqual({
      kind: 'refreshed',
      tokens: { accessToken: 'new-access', refreshToken: 'new-refresh' },
    })
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/token?grant_type=refresh_token',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ apikey: 'anon' }),
        body: JSON.stringify({ refresh_token: 'old-refresh' }),
      })
    )
  })

  it('reports a rejected refresh token as revoked', async () => {
    const fetchImpl = respond(400, { error_code: 'refresh_token_not_found' })
    expect(await refreshSession(config, 'gone', fetchImpl)).toEqual({ kind: 'revoked' })
  })

  it('keeps the session when Supabase is rate limiting, down or unreachable', async () => {
    expect(await refreshSession(config, 'r', respond(429, {}))).toEqual({ kind: 'unavailable' })
    expect(await refreshSession(config, 'r', respond(503, {}))).toEqual({ kind: 'unavailable' })
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    expect(await refreshSession(config, 'r', offline)).toEqual({ kind: 'unavailable' })
  })
})
