/**
 * OAuth 2.1 PKCE Authorization Server Engine
 * Implements RFC 8414 (OAuth Server Metadata), RFC 7636 (PKCE), RFC 9207 (Issuer Identification).
 */

import crypto from 'crypto'
import { createAgentOperationStore } from '@/lib/agent-operations/store'
import { API_KEY_SCOPES } from '@/lib/api-keys'

type OAuthStore = ReturnType<typeof createAgentOperationStore>

function oauthStore(): OAuthStore | null {
  // OAuth protocol tests exercise the deliberately in-memory store even when a
  // developer has a real Supabase project configured in their shell.
  if (process.env.NODE_ENV === 'test') return null

  return createAgentOperationStore()
}

export interface OAuthClient {
  clientId: string
  clientSecret?: string
  clientName: string
  redirectUris: string[]
  userId?: string
  isFirstParty: boolean
}

export interface OAuthCode {
  code: string
  clientId: string
  userId: string
  redirectUri: string
  scope: string
  codeChallenge: string
  codeChallengeMethod: string
  expiresAt: Date
}

export interface OAuthTokenResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token?: string
  scope: string
}

interface TokenSession {
  userId: string
  clientId: string
  scope: string
  expiresAt: Date
}

// In-memory fallback stores for non-DB / edge / test environments
const inMemoryClients = new Map<string, OAuthClient>([
  [
    'claude-desktop',
    {
      clientId: 'claude-desktop',
      clientName: 'Claude Desktop Connector',
      redirectUris: [
        'https://claude.ai/api/mcp/oauth_callback',
        'http://localhost:3000/callback',
        'http://127.0.0.1:3000/callback',
      ],
      isFirstParty: true,
    },
  ],
  [
    'openai-gpt',
    {
      clientId: 'openai-gpt',
      clientName: 'ChatGPT / OpenAI Actions',
      redirectUris: ['https://chatgpt.com/aip/callback', 'https://chat.openai.com/aip/callback'],
      isFirstParty: true,
    },
  ],
  [
    'cursor-ide',
    {
      clientId: 'cursor-ide',
      clientName: 'Cursor AI IDE',
      redirectUris: ['http://localhost:3000/callback', 'cursor://oauth/callback'],
      isFirstParty: true,
    },
  ],
  [
    'newsjack-web',
    {
      clientId: 'newsjack-web',
      clientName: 'NewsJack Web App',
      redirectUris: ['https://newsjack.cc/auth/callback', 'http://localhost:3000/auth/callback'],
      isFirstParty: true,
    },
  ],
])

const inMemoryCodes = new Map<string, OAuthCode>()
const inMemoryTokens = new Map<string, TokenSession>()
const inMemoryRefreshTokens = new Map<string, TokenSession>()

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

/**
 * Verify PKCE code_verifier against code_challenge using code_challenge_method.
 */
export function verifyPkce(verifier: string, challenge: string, method: string = 'S256'): boolean {
  if (!verifier || !challenge) return false
  if (method === 'plain') {
    return verifier === challenge
  }
  if (method === 'S256') {
    const computed = crypto.createHash('sha256').update(verifier).digest('base64url')
    return computed === challenge
  }
  return false
}

/**
 * Get or register an OAuth client.
 */
export async function getOAuthClient(clientId: string): Promise<OAuthClient | null> {
  if (inMemoryClients.has(clientId)) {
    return inMemoryClients.get(clientId)!
  }

  const supabase = oauthStore()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('mcp_oauth_clients')
    .select('*')
    .eq('client_id', clientId)
    .maybeSingle()

  if (error) throw error
  if (data) {
    return {
      clientId: data.client_id,
      clientSecret: data.client_secret ?? undefined,
      clientName: data.client_name,
      redirectUris: data.redirect_uris || [],
      userId: data.user_id ?? undefined,
      isFirstParty: data.is_first_party || false,
    }
  }

  return null
}

/**
 * Register a dynamic OAuth client (RFC 7591)
 */
export async function registerOAuthClient(params: {
  clientName: string
  redirectUris: string[]
  userId?: string
  isFirstParty?: boolean
}): Promise<OAuthClient> {
  const clientId = `nj_client_${crypto.randomBytes(16).toString('hex')}`
  const clientSecret = `nj_sec_${crypto.randomBytes(32).toString('hex')}`

  const client: OAuthClient = {
    clientId,
    clientSecret,
    clientName: params.clientName,
    redirectUris: params.redirectUris,
    userId: params.userId,
    isFirstParty: params.isFirstParty ?? false,
  }

  const supabase = oauthStore()
  if (supabase) {
    const { error } = await supabase.from('mcp_oauth_clients').insert({
      client_id: clientId,
      client_secret: clientSecret,
      client_name: params.clientName,
      redirect_uris: params.redirectUris,
      user_id: params.userId || null,
      is_first_party: params.isFirstParty ?? false,
    })
    if (error) throw error
  }

  inMemoryClients.set(clientId, client)
  return client
}

/**
 * Generate an authorization code
 */
export async function createAuthorizationCode(params: {
  clientId: string
  userId: string
  redirectUri: string
  scope: string
  codeChallenge: string
  codeChallengeMethod?: string
}): Promise<string> {
  const code = `nj_code_${crypto.randomBytes(24).toString('hex')}`
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

  const oauthCode: OAuthCode = {
    code,
    clientId: params.clientId,
    userId: params.userId,
    redirectUri: params.redirectUri,
    scope: params.scope || 'read:stories generate:posts roast:posts',
    codeChallenge: params.codeChallenge,
    codeChallengeMethod: params.codeChallengeMethod || 'S256',
    expiresAt,
  }

  const supabase = oauthStore()
  if (supabase) {
    const { error } = await supabase.from('mcp_oauth_codes').insert({
      code,
      client_id: params.clientId,
      user_id: params.userId,
      redirect_uri: params.redirectUri,
      scope: oauthCode.scope,
      code_challenge: params.codeChallenge,
      code_challenge_method: oauthCode.codeChallengeMethod,
      expires_at: expiresAt.toISOString(),
    })
    if (error) throw error
  }

  inMemoryCodes.set(code, oauthCode)
  return code
}

function oauthCodeFromRow(row: DatabaseOAuthCodeRow): OAuthCode {
  return {
    code: row.code,
    clientId: row.client_id,
    userId: row.user_id,
    redirectUri: row.redirect_uri,
    scope: row.scope,
    codeChallenge: row.code_challenge,
    codeChallengeMethod: row.code_challenge_method,
    expiresAt: new Date(row.expires_at),
  }
}

type DatabaseOAuthCodeRow = {
  code: string
  client_id: string
  user_id: string
  redirect_uri: string
  scope: string
  code_challenge: string
  code_challenge_method: string
  expires_at: string
}

async function loadAuthorizationCode(
  code: string,
  store: OAuthStore | null
): Promise<OAuthCode | null> {
  const memoryCode = inMemoryCodes.get(code)
  if (memoryCode) return memoryCode
  if (!store) return null

  const { data, error } = await store
    .from('mcp_oauth_codes')
    .select('*')
    .eq('code', code)
    .is('used_at', null)
    .maybeSingle()
  if (error) throw error
  return data ? oauthCodeFromRow(data) : null
}

function validateAuthorizationCode(
  code: OAuthCode | null,
  params: { code: string; clientId: string; redirectUri: string; codeVerifier: string }
): asserts code is OAuthCode {
  if (!code) throw new Error('invalid_grant: Invalid or expired authorization code')
  if (new Date() > code.expiresAt) {
    inMemoryCodes.delete(params.code)
    throw new Error('invalid_grant: Authorization code expired')
  }
  if (code.clientId !== params.clientId) throw new Error('invalid_grant: Client mismatch')
  if (code.redirectUri !== params.redirectUri) {
    throw new Error('invalid_grant: Redirect URI mismatch')
  }
  if (!verifyPkce(params.codeVerifier, code.codeChallenge, code.codeChallengeMethod)) {
    throw new Error('invalid_grant: PKCE verification failed')
  }
}

async function claimAuthorizationCode(code: string, store: OAuthStore | null): Promise<void> {
  if (store) {
    const { data, error } = await store
      .from('mcp_oauth_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('code', code)
      .is('used_at', null)
      .select('id')
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error('invalid_grant: Authorization code already used')
  }
  inMemoryCodes.delete(code)
}

async function issueCodeTokens(
  code: OAuthCode,
  store: OAuthStore | null
): Promise<OAuthTokenResponse> {
  const accessToken = `nj_tok_${crypto.randomBytes(32).toString('hex')}`
  const refreshToken = `nj_ref_${crypto.randomBytes(32).toString('hex')}`
  const accessHash = hashToken(accessToken)
  const refreshHash = hashToken(refreshToken)
  const expiresIn = 30 * 24 * 60 * 60
  const expiresAt = new Date(Date.now() + expiresIn * 1000)

  if (store) {
    const { error } = await store.from('mcp_oauth_tokens').insert({
      token_hash: accessHash,
      refresh_token_hash: refreshHash,
      client_id: code.clientId,
      user_id: code.userId,
      scope: code.scope,
      expires_at: expiresAt.toISOString(),
    })
    if (error) throw error
  }

  const session = { userId: code.userId, clientId: code.clientId, scope: code.scope, expiresAt }
  inMemoryTokens.set(accessHash, session)
  inMemoryRefreshTokens.set(refreshHash, {
    ...session,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
  })
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: refreshToken,
    scope: code.scope,
  }
}

/** Exchange an authorization code for persisted access and refresh tokens. */
export async function exchangeCodeForTokens(params: {
  code: string
  clientId: string
  redirectUri: string
  codeVerifier: string
}): Promise<OAuthTokenResponse> {
  const store = oauthStore()
  const code = await loadAuthorizationCode(params.code, store)
  validateAuthorizationCode(code, params)
  await claimAuthorizationCode(params.code, store)
  return issueCodeTokens(code, store)
}

function secretsMatch(expected: string, provided: string): boolean {
  const left = Buffer.from(expected)
  const right = Buffer.from(provided)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function validatedScope(requested?: string): string {
  const scopes = (requested || 'read:stories generate:posts roast:posts').split(' ').filter(Boolean)
  if (scopes.some((scope) => !API_KEY_SCOPES.includes(scope as (typeof API_KEY_SCOPES)[number]))) {
    throw new Error('invalid_scope: One or more requested scopes are not supported')
  }
  return [...new Set(scopes)].join(' ')
}

/** Issue an owner-bound token for a registered confidential OAuth client. */
export async function issueClientCredentialsToken(params: {
  clientId: string
  clientSecret: string
  scope?: string
}): Promise<OAuthTokenResponse> {
  const client = await getOAuthClient(params.clientId)
  if (
    !client?.clientSecret ||
    !client.userId ||
    !secretsMatch(client.clientSecret, params.clientSecret)
  ) {
    throw new Error('invalid_client: Unknown client or invalid client credentials')
  }

  const scope = validatedScope(params.scope)
  const accessToken = `nj_tok_${crypto.randomBytes(32).toString('hex')}`
  const tokenHash = hashToken(accessToken)
  const expiresIn = 24 * 60 * 60
  const expiresAt = new Date(Date.now() + expiresIn * 1000)
  const supabase = oauthStore()

  if (supabase) {
    const { error } = await supabase.from('mcp_oauth_tokens').insert({
      token_hash: tokenHash,
      client_id: client.clientId,
      user_id: client.userId,
      scope,
      expires_at: expiresAt.toISOString(),
    })
    if (error) throw error
  }

  inMemoryTokens.set(tokenHash, {
    userId: client.userId,
    clientId: client.clientId,
    scope,
    expiresAt,
  })

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    scope,
  }
}

async function loadRefreshSession(
  refreshHash: string,
  store: OAuthStore | null
): Promise<TokenSession | null> {
  const memorySession = inMemoryRefreshTokens.get(refreshHash)
  if (memorySession) return memorySession
  if (!store) return null

  const { data, error } = await store
    .from('mcp_oauth_tokens')
    .select('*')
    .eq('refresh_token_hash', refreshHash)
    .is('revoked_at', null)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    userId: data.user_id,
    clientId: data.client_id,
    scope: data.scope,
    expiresAt: new Date(data.expires_at),
  }
}

function requireRefreshSession(
  session: TokenSession | null,
  clientId: string
): asserts session is TokenSession {
  if (!session || new Date() > session.expiresAt || session.clientId !== clientId) {
    throw new Error('invalid_grant: Invalid or expired refresh token')
  }
}

async function issueRefreshedAccessToken(
  refreshToken: string,
  session: TokenSession,
  store: OAuthStore | null
): Promise<OAuthTokenResponse> {
  const accessToken = `nj_tok_${crypto.randomBytes(32).toString('hex')}`
  const tokenHash = hashToken(accessToken)
  const expiresIn = 30 * 24 * 60 * 60
  const expiresAt = new Date(Date.now() + expiresIn * 1000)
  if (store) {
    const { error } = await store.from('mcp_oauth_tokens').insert({
      token_hash: tokenHash,
      refresh_token_hash: null,
      client_id: session.clientId,
      user_id: session.userId,
      scope: session.scope,
      expires_at: expiresAt.toISOString(),
    })
    if (error) throw error
  }

  inMemoryTokens.set(tokenHash, { ...session, expiresAt })
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: refreshToken,
    scope: session.scope,
  }
}

/** Exchange a refresh token for a fresh persisted access token. */
export async function refreshAccessToken(params: {
  refreshToken: string
  clientId: string
}): Promise<OAuthTokenResponse> {
  const store = oauthStore()
  const session = await loadRefreshSession(hashToken(params.refreshToken), store)
  requireRefreshSession(session, params.clientId)
  return issueRefreshedAccessToken(params.refreshToken, session, store)
}

/**
 * Revoke an access token or refresh token
 */
export async function revokeToken(token: string): Promise<boolean> {
  const tokenHash = hashToken(token)
  const supabase = oauthStore()

  if (supabase) {
    const { error } = await supabase
      .from('mcp_oauth_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .or(`token_hash.eq.${tokenHash},refresh_token_hash.eq.${tokenHash}`)
    if (error) throw error
  }

  inMemoryTokens.delete(tokenHash)
  inMemoryRefreshTokens.delete(tokenHash)
  return true
}

export interface OAuthIdentity {
  userId: string
  clientId: string
  scope: string[]
}

function tokenIdentity(
  session: Pick<TokenSession, 'userId' | 'clientId' | 'scope'>
): OAuthIdentity {
  return {
    userId: session.userId,
    clientId: session.clientId,
    scope: session.scope.split(' ').filter(Boolean),
  }
}

function memoryTokenIdentity(tokenHash: string): OAuthIdentity | null {
  const session = inMemoryTokens.get(tokenHash)
  if (!session) return null
  if (new Date() <= session.expiresAt) return tokenIdentity(session)
  inMemoryTokens.delete(tokenHash)
  return null
}

async function databaseTokenIdentity(
  tokenHash: string,
  store: OAuthStore
): Promise<OAuthIdentity | null> {
  const verified = await store.rpc('verify_mcp_token', { p_token_hash: tokenHash })
  if (!verified.error) {
    const entry = verified.data?.[0]
    return entry
      ? tokenIdentity({
          userId: entry.user_id,
          clientId: entry.client_id,
          scope: entry.scope || '',
        })
      : null
  }

  const { data, error } = await store
    .from('mcp_oauth_tokens')
    .select('*')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (error) throw error
  return data
    ? tokenIdentity({ userId: data.user_id, clientId: data.client_id, scope: data.scope })
    : null
}

/** Validate an access token and fail closed when its store is unavailable. */
export async function validateAccessToken(token: string): Promise<OAuthIdentity | null> {
  const tokenHash = hashToken(token)
  const memoryIdentity = memoryTokenIdentity(tokenHash)
  if (memoryIdentity) return memoryIdentity
  try {
    const store = oauthStore()
    return store ? await databaseTokenIdentity(tokenHash, store) : null
  } catch {
    return null
  }
}
