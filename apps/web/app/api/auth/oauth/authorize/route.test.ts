import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const getUser = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({ auth: { getUser } })),
}))

import { GET, POST } from './route'

const CHALLENGE = 'a'.repeat(43)
const REDIRECT_URI = 'https://claude.ai/api/mcp/oauth_callback'

function authorizeUrl(overrides: Record<string, string> = {}) {
  const url = new URL('https://newsjack.cc/api/auth/oauth/authorize')
  const values = {
    client_id: 'claude-desktop',
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'read:stories generate:posts',
    state: 'state-1',
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) url.searchParams.set(key, value)
  return url
}

function postRequest(overrides: Record<string, unknown> = {}) {
  return new NextRequest('https://newsjack.cc/api/auth/oauth/authorize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: 'claude-desktop',
      redirect_uri: REDIRECT_URI,
      scope: 'read:stories generate:posts',
      state: 'state-1',
      code_challenge: CHALLENGE,
      code_challenge_method: 'S256',
      action: 'allow',
      ...overrides,
    }),
  })
}

beforeEach(() => {
  getUser.mockReset()
  getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
})

describe('OAuth authorisation request validation', () => {
  it('rejects an unregistered redirect before opening a browser session', async () => {
    const response = await GET(
      new NextRequest(authorizeUrl({ redirect_uri: 'https://attacker.example/callback' }))
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'invalid_request',
      error_description: 'redirect_uri is not registered',
    })
    expect(getUser).not.toHaveBeenCalled()
  })

  it('requires S256 PKCE and known scopes', async () => {
    const plain = await GET(new NextRequest(authorizeUrl({ code_challenge_method: 'plain' })))
    expect(plain.status).toBe(400)

    const unknownScope = await GET(new NextRequest(authorizeUrl({ scope: 'admin:everything' })))
    expect(unknownScope.status).toBe(400)
    await expect(unknownScope.json()).resolves.toMatchObject({ error: 'invalid_scope' })
  })

  it('sends a signed-out user to sign in with the validated request', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    const response = await GET(new NextRequest(authorizeUrl()))

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain('/signin?redirect=')
  })

  it('does not turn a denied request into an open redirect', async () => {
    const response = await POST(
      postRequest({ action: 'deny', redirect_uri: 'https://attacker.example/callback' })
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error_description: 'redirect_uri is not registered',
    })
  })

  it('issues an authorisation code only for a validated client request', async () => {
    const response = await POST(postRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.code).toMatch(/^nj_code_/)
    const redirect = new URL(body.redirect_url)
    expect(`${redirect.origin}${redirect.pathname}`).toBe(REDIRECT_URI)
    expect(redirect.searchParams.get('state')).toBe('state-1')
    expect(redirect.searchParams.get('code')).toBe(body.code)
  })
})
