/**
 * POST /api/generate authentication. The extension calls this route with a
 * Supabase access token as a Bearer header and no cookie; the web app calls it
 * with a session cookie. generatePost is stubbed so the tests see which user
 * and which Supabase client the route hands to the generation pipeline.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

const auth = vi.hoisted(() => ({
  cookieUser: null as { id: string } | null,
  validTokens: new Map<string, { id: string }>(),
  tokenClients: [] as string[],
  generated: [] as { source: string; userId: string }[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    source: 'cookie',
    auth: { getUser: async () => ({ data: { user: auth.cookieUser } }) },
  }),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (
    _url: string,
    _key: string,
    options: { global: { headers: Record<string, string> } }
  ) => {
    const token = options.global.headers.Authorization.replace(/^Bearer /, '')
    auth.tokenClients.push(token)
    return {
      source: `token:${token}`,
      auth: {
        getUser: async (jwt: string) => ({ data: { user: auth.validTokens.get(jwt) ?? null } }),
      },
    }
  },
}))

vi.mock('@/lib/generate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/generate')>()
  return {
    ...actual,
    generatePost: async (supabase: { source: string }, userId: string) => {
      auth.generated.push({ source: supabase.source, userId })
      return { content: 'A Jack.' }
    },
  }
})

import { POST } from './route'

function post(authorization?: string) {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (authorization) headers.set('authorization', authorization)
  return POST(
    new NextRequest('https://newsjack.cc/api/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        storyId: '11111111-1111-4111-8111-111111111111',
        platform: 'linkedin',
      }),
    })
  )
}

describe('POST /api/generate authentication', () => {
  beforeEach(() => {
    auth.cookieUser = null
    auth.validTokens = new Map([['valid-access-token', { id: 'user-ext' }]])
    auth.tokenClients = []
    auth.generated = []
  })

  it('generates for a cookie session through the cookie client', async () => {
    auth.cookieUser = { id: 'user-web' }
    const res = await post()
    expect(res.status).toBe(200)
    expect(auth.generated).toEqual([{ source: 'cookie', userId: 'user-web' }])
    expect(auth.tokenClients).toEqual([])
  })

  it('generates for the extension’s access token through a client scoped to that token', async () => {
    const res = await post('Bearer valid-access-token')
    expect(res.status).toBe(200)
    expect(auth.generated).toEqual([{ source: 'token:valid-access-token', userId: 'user-ext' }])
  })

  it('refuses a garbage Bearer token before generating', async () => {
    const res = await post('Bearer not-a-real-jwt')
    expect(res.status).toBe(401)
    expect(auth.generated).toEqual([])
  })

  it('does not treat nj_ak_ API keys as Supabase tokens', async () => {
    const res = await post('Bearer nj_ak_live_abc123')
    expect(res.status).toBe(401)
    expect(auth.tokenClients).toEqual([])
    expect(auth.generated).toEqual([])
  })
})
