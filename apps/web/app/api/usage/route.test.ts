/**
 * GET /api/usage serves two callers: the web app with a session cookie, and the
 * Chrome extension with a Supabase access token as a Bearer header and no
 * cookie. Both Supabase clients are stubbed at the module boundary; each read
 * records which client served it, so the tests can see the Bearer path stays
 * scoped to the token's user rather than falling back to another client.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  cookieUser: null as { id: string } | null,
  validTokens: new Map<string, { id: string }>(),
  tokenClients: [] as { token: string; headers: Record<string, string> }[],
  reads: [] as string[],
}))

function fakeClient(source: string, getUser: (jwt?: string) => { id: string } | null) {
  const rows: Record<string, unknown> = {
    subscriptions: { tier: 'pro' },
    daily_usage: { content_generated: 3, roasts_used: 1 },
    tier_limits: { stories_per_day: 25, roasts_per_day: 5 },
  }
  return {
    auth: {
      getUser: async (jwt?: string) => {
        const user = getUser(jwt)
        return { data: { user }, error: user ? null : { message: 'invalid JWT' } }
      },
    },
    from(table: string) {
      const chain: Record<string, unknown> = {}
      chain.select = () => chain
      chain.eq = () => chain
      chain.maybeSingle = async () => {
        auth.reads.push(`${source}:${table}`)
        return { data: rows[table], error: null }
      }
      return chain
    },
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => fakeClient('cookie', () => auth.cookieUser),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (
    _url: string,
    _key: string,
    options: { global: { headers: Record<string, string> } }
  ) => {
    const token = options.global.headers.Authorization.replace(/^Bearer /, '')
    auth.tokenClients.push({ token, headers: options.global.headers })
    return fakeClient(`token:${token}`, (jwt) => auth.validTokens.get(jwt ?? '') ?? null)
  },
}))

import { GET } from './route'

function get(authorization?: string) {
  const headers = new Headers()
  if (authorization) headers.set('authorization', authorization)
  return GET(new Request('https://newsjack.cc/api/usage', { headers }))
}

describe('GET /api/usage', () => {
  beforeEach(() => {
    auth.cookieUser = null
    auth.validTokens = new Map([['valid-access-token', { id: 'user-ext' }]])
    auth.tokenClients = []
    auth.reads = []
  })

  it('serves a signed-in cookie session without touching the Bearer path', async () => {
    auth.cookieUser = { id: 'user-web' }
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      used: 3,
      limit: 25,
      tier: 'pro',
      roasts: { used: 1, limit: 5 },
    })
    expect(auth.tokenClients).toEqual([])
    expect(auth.reads.every((read) => read.startsWith('cookie:'))).toBe(true)
  })

  it('accepts the extension’s Supabase access token and reads as that user', async () => {
    const res = await get('Bearer valid-access-token')
    expect(res.status).toBe(200)
    expect((await res.json()).used).toBe(3)
    expect(auth.tokenClients).toEqual([
      { token: 'valid-access-token', headers: { Authorization: 'Bearer valid-access-token' } },
    ])
    expect(auth.reads).toEqual([
      'token:valid-access-token:subscriptions',
      'token:valid-access-token:daily_usage',
      'token:valid-access-token:tier_limits',
    ])
  })

  it('refuses a garbage Bearer token', async () => {
    const res = await get('Bearer not-a-real-jwt')
    expect(res.status).toBe(401)
    expect(auth.reads).toEqual([])
  })

  it('leaves nj_ak_ API keys to the Agent Operations boundary', async () => {
    const res = await get('Bearer nj_ak_live_abc123')
    expect(res.status).toBe(401)
    expect(auth.tokenClients).toEqual([])
  })

  it('refuses a request with neither a cookie session nor a Bearer token', async () => {
    const res = await get()
    expect(res.status).toBe(401)
    expect(auth.tokenClients).toEqual([])
  })
})
