import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Dynamic client registration is what lets a host that has never seen this
 * server connect at all. ChatGPT needs CIMD or DCR before it will offer account
 * linking, Claude requires OAuth 2.0 for any authenticated service, and Muse
 * asks whether registration is dynamic so it knows whether it must allowlist a
 * callback. A regression here silently closes all three.
 */

const registerOAuthClient = vi.fn()

vi.mock('@/lib/mcp/oauth-service', () => ({
  registerOAuthClient: (...a: unknown[]) => registerOAuthClient(...a),
}))

const { POST } = await import('./route')
const { GET: getDiscovery } = await import('@/app/.well-known/oauth-authorization-server/route')

function register(body: unknown) {
  return new Request('https://newsjack.cc/api/auth/oauth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as never
}

const VALID = {
  client_name: 'ChatGPT',
  redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
  grant_types: ['authorization_code'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
}

beforeEach(() => {
  registerOAuthClient.mockReset()
  registerOAuthClient.mockResolvedValue({
    clientId: 'nj_client_abc123',
    clientSecret: 'nj_sec_def456',
    clientName: 'ChatGPT',
    redirectUris: VALID.redirect_uris,
    isFirstParty: false,
  })
})

describe('the discovery document points at this endpoint', () => {
  it('advertises /api/auth/oauth/register, not the agent-registration route', async () => {
    const body = await (await getDiscovery()).json()
    expect(body.registration_endpoint).toBe('https://newsjack.cc/api/auth/oauth/register')
  })

  it('supports PKCE S256, which every host requires', async () => {
    const body = await (await getDiscovery()).json()
    expect(body.code_challenge_methods_supported).toContain('S256')
  })
})

describe('POST /api/auth/oauth/register', () => {
  it('registers a client and returns RFC 7591 metadata', async () => {
    const response = await POST(register(VALID))
    const body = await response.json()
    expect(response.status).toBe(201)
    expect(body.client_id).toBe('nj_client_abc123')
    expect(body.redirect_uris).toEqual(VALID.redirect_uris)
    expect(body.token_endpoint_auth_method).toBe('none')
    expect(body.grant_types).toEqual(['authorization_code'])
  })

  it('never lets a registration response be cached', async () => {
    const response = await POST(register(VALID))
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('defaults to a public client when the method is omitted', async () => {
    const { client_name, redirect_uris } = VALID
    const response = await POST(register({ client_name, redirect_uris }))
    expect((await response.json()).token_endpoint_auth_method).toBe('none')
  })

  it('does not bind a client to a user, because nobody has signed in yet', async () => {
    await POST(register(VALID))
    expect(registerOAuthClient).toHaveBeenCalledWith(
      expect.objectContaining({ isFirstParty: false, redirectUris: VALID.redirect_uris })
    )
  })

  it('requires a redirect URI', async () => {
    const response = await POST(register({ client_name: 'ChatGPT' }))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('invalid_redirect_uri')
  })

  it('rejects an empty redirect URI list', async () => {
    expect((await POST(register({ ...VALID, redirect_uris: [] }))).status).toBe(400)
  })

  it('rejects a plain http redirect that is not loopback', async () => {
    const response = await POST(
      register({ ...VALID, redirect_uris: ['http://evil.example.com/cb'] })
    )
    expect(response.status).toBe(400)
    expect(registerOAuthClient).not.toHaveBeenCalled()
  })

  it('allows http on loopback for local development', async () => {
    const response = await POST(
      register({ ...VALID, redirect_uris: ['http://localhost:6274/callback'] })
    )
    expect(response.status).toBe(201)
  })

  it('rejects a non-URI redirect', async () => {
    expect((await POST(register({ ...VALID, redirect_uris: ['not a uri'] }))).status).toBe(400)
  })

  it('caps the number of redirect URIs', async () => {
    const many = Array.from({ length: 6 }, (_, i) => `https://host${i}.example.com/cb`)
    expect((await POST(register({ ...VALID, redirect_uris: many }))).status).toBe(400)
  })

  it('rejects a token endpoint auth method it does not support', async () => {
    const response = await POST(
      register({ ...VALID, token_endpoint_auth_method: 'private_key_jwt' })
    )
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('invalid_client_metadata')
  })

  it('rejects a grant type it cannot honour', async () => {
    expect((await POST(register({ ...VALID, grant_types: ['implicit'] }))).status).toBe(400)
  })

  it('rejects an unsupported response type', async () => {
    expect((await POST(register({ ...VALID, response_types: ['token'] }))).status).toBe(400)
  })

  it('rejects malformed JSON without leaking anything', async () => {
    const response = await POST(register('{not json'))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('invalid_client_metadata')
  })

  it('caps the client name', async () => {
    const response = await POST(register({ ...VALID, client_name: 'x'.repeat(121) }))
    expect(response.status).toBe(400)
  })

  it('supplies a default name when none is given', async () => {
    await POST(register({ redirect_uris: VALID.redirect_uris }))
    expect(registerOAuthClient).toHaveBeenCalledWith(
      expect.objectContaining({ clientName: 'MCP client' })
    )
  })

  it('never surfaces a storage error body to an unauthenticated caller', async () => {
    registerOAuthClient.mockRejectedValue(
      new Error('duplicate key value violates unique constraint')
    )
    const response = await POST(register(VALID))
    const body = await response.json()
    expect(response.status).toBe(500)
    expect(body.error).toBe('server_error')
    expect(JSON.stringify(body)).not.toMatch(/duplicate key|constraint/)
  })
})
