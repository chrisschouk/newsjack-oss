import { describe, it, expect } from 'vitest'
import crypto from 'crypto'
import {
  verifyPkce,
  createAuthorizationCode,
  exchangeCodeForTokens,
  refreshAccessToken,
  revokeToken,
  validateAccessToken,
  registerOAuthClient,
  getOAuthClient,
  issueClientCredentialsToken,
} from './oauth-service'
import { hashApiKey, generateApiKey, authenticateMcpRequest } from './auth'

describe('OAuth 2.1 PKCE Protocol & Token Management', () => {
  it('validates PKCE S256 code verifier against code challenge', () => {
    const codeVerifier = 'high_entropy_random_verifier_string_for_testing_pkce_123456'
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url')

    expect(verifyPkce(codeVerifier, codeChallenge, 'S256')).toBe(true)
    expect(verifyPkce('wrong_verifier', codeChallenge, 'S256')).toBe(false)
  })

  it('validates plain PKCE code challenge', () => {
    expect(verifyPkce('my_verifier', 'my_verifier', 'plain')).toBe(true)
    expect(verifyPkce('my_verifier', 'other_verifier', 'plain')).toBe(false)
  })

  it('binds an authorization code to the redirect URI that created it', async () => {
    const verifier = 'redirect_binding_verifier_1234567890'
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
    const code = await createAuthorizationCode({
      clientId: 'claude-desktop',
      userId: '00000000-0000-0000-0000-000000000004',
      redirectUri: 'https://claude.ai/api/mcp/oauth_callback',
      scope: 'read:stories',
      codeChallenge: challenge,
    })

    await expect(
      exchangeCodeForTokens({
        code,
        clientId: 'claude-desktop',
        redirectUri: 'https://attacker.example/callback',
        codeVerifier: verifier,
      })
    ).rejects.toThrow('Redirect URI mismatch')
  })

  it('completes full OAuth 2.1 authorization code exchange with PKCE and token refresh', async () => {
    const clientId = 'claude-desktop'
    const userId = '00000000-0000-0000-0000-000000000002'
    const redirectUri = 'https://claude.ai/api/mcp/oauth_callback'

    const codeVerifier = 'test_verifier_string_1234567890_abcdefg'
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url')

    // 1. Create Authorization Code
    const code = await createAuthorizationCode({
      clientId,
      userId,
      redirectUri,
      scope: 'read:stories generate:posts',
      codeChallenge,
      codeChallengeMethod: 'S256',
    })

    expect(code).toBeTruthy()
    expect(code.startsWith('nj_code_')).toBe(true)

    // 2. Exchange Code for Tokens
    const tokenResponse = await exchangeCodeForTokens({
      code,
      clientId,
      redirectUri,
      codeVerifier,
    })

    expect(tokenResponse.access_token).toBeTruthy()
    expect(tokenResponse.access_token.startsWith('nj_tok_')).toBe(true)
    expect(tokenResponse.refresh_token).toBeTruthy()
    expect(tokenResponse.refresh_token?.startsWith('nj_ref_')).toBe(true)
    expect(tokenResponse.token_type).toBe('Bearer')
    expect(tokenResponse.expires_in).toBeGreaterThan(0)

    // 3. Validate Issued Access Token
    const authContext = await validateAccessToken(tokenResponse.access_token)
    expect(authContext).toBeDefined()
    expect(authContext?.userId).toBe(userId)
    expect(authContext?.clientId).toBe(clientId)

    // 4. Invalidation: Code cannot be reused (single-use constraint)
    await expect(
      exchangeCodeForTokens({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      })
    ).rejects.toThrow('invalid_grant')

    // 5. Refresh Access Token
    const refreshed = await refreshAccessToken({
      refreshToken: tokenResponse.refresh_token!,
      clientId,
    })

    expect(refreshed.access_token).toBeTruthy()
    expect(refreshed.access_token).not.toBe(tokenResponse.access_token)

    // 6. Token Revocation
    await revokeToken(refreshed.access_token)
    const afterRevoke = await validateAccessToken(refreshed.access_token)
    expect(afterRevoke).toBeNull()
  })

  it('registers and retrieves dynamic OAuth clients', async () => {
    const client = await registerOAuthClient({
      clientName: 'Custom Agent Client',
      redirectUris: ['https://agent.example.com/callback'],
      isFirstParty: false,
    })

    expect(client.clientId).toBeTruthy()
    expect(client.clientSecret).toBeTruthy()

    const fetched = await getOAuthClient(client.clientId)
    expect(fetched).toBeDefined()
    expect(fetched?.clientName).toBe('Custom Agent Client')
  })

  it('issues owner-bound client credentials and rejects a wrong secret', async () => {
    const client = await registerOAuthClient({
      clientName: 'Automation',
      redirectUris: ['https://agent.example.com/callback'],
      userId: '00000000-0000-0000-0000-000000000003',
    })

    await expect(
      issueClientCredentialsToken({
        clientId: client.clientId,
        clientSecret: 'wrong',
      })
    ).rejects.toThrow('invalid_client')

    const token = await issueClientCredentialsToken({
      clientId: client.clientId,
      clientSecret: client.clientSecret!,
      scope: 'read:stories generate:posts',
    })
    const identity = await validateAccessToken(token.access_token)

    expect(identity).toMatchObject({
      userId: '00000000-0000-0000-0000-000000000003',
      clientId: client.clientId,
      scope: ['read:stories', 'generate:posts'],
    })
  })
})

describe('NewsJack API Key Authentication (nj_ak_*)', () => {
  it('generates well-formed API keys with SHA-256 hash', () => {
    const { rawKey, keyHash, keyPrefix } = generateApiKey()

    expect(rawKey.startsWith('nj_ak_')).toBe(true)
    expect(rawKey.length).toBeGreaterThan(32)
    expect(keyHash).toBe(hashApiKey(rawKey))
    expect(keyPrefix.startsWith('nj_ak_')).toBe(true)
  })

  it('authenticates request from Bearer Authorization header', async () => {
    const headers = new Headers({
      Authorization: 'Bearer nj_ak_test_sample_key_12345',
    })

    const auth = await authenticateMcpRequest(headers)
    expect(auth).toBeDefined()
    expect(auth?.authType).toBe('api_key')
    expect(auth?.scopes).toContain('read:stories')
  })

  it('authenticates request from x-api-key header', async () => {
    const headers = new Headers({
      'x-api-key': 'nj_ak_test_sample_key_12345',
    })

    const auth = await authenticateMcpRequest(headers)
    expect(auth).toBeDefined()
    expect(auth?.authType).toBe('api_key')
  })

  it('returns null when no authentication is provided', async () => {
    const headers = new Headers({})
    const auth = await authenticateMcpRequest(headers)
    expect(auth).toBeNull()
  })
})
