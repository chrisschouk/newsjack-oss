import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getOAuthClient, createAuthorizationCode, type OAuthClient } from '@/lib/mcp/oauth-service'
import { API_KEY_SCOPES } from '@/lib/api-keys'

export const dynamic = 'force-dynamic'

const DEFAULT_SCOPE = 'read:stories generate:posts roast:posts'
const PKCE_CHALLENGE = /^[A-Za-z0-9._~-]{43,128}$/

interface AuthorizationRequest {
  clientId: string
  redirectUri: string
  responseType: string
  scope: string
  state: string
  codeChallenge: string
  codeChallengeMethod: string
  action?: string
}

class AuthorizationRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400
  ) {
    super(message)
  }
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status })
}

function queryRequest(req: NextRequest): AuthorizationRequest {
  const query = req.nextUrl.searchParams
  return {
    clientId: query.get('client_id') ?? '',
    redirectUri: query.get('redirect_uri') ?? '',
    responseType: query.get('response_type') ?? 'code',
    scope: query.get('scope') ?? DEFAULT_SCOPE,
    state: query.get('state') ?? '',
    codeChallenge: query.get('code_challenge') ?? '',
    codeChallengeMethod: query.get('code_challenge_method') ?? 'S256',
  }
}

function stringField(body: Record<string, unknown>, key: string): string {
  return typeof body[key] === 'string' ? body[key] : ''
}

async function bodyRequest(req: NextRequest): Promise<AuthorizationRequest> {
  const value = (await req.json()) as unknown
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AuthorizationRequestError('invalid_request', 'Request body must be an object')
  }
  const body = value as Record<string, unknown>
  return {
    clientId: stringField(body, 'client_id'),
    redirectUri: stringField(body, 'redirect_uri'),
    responseType: 'code',
    scope: stringField(body, 'scope') || DEFAULT_SCOPE,
    state: stringField(body, 'state'),
    codeChallenge: stringField(body, 'code_challenge'),
    codeChallengeMethod: stringField(body, 'code_challenge_method') || 'S256',
    action: stringField(body, 'action'),
  }
}

function validateScope(scope: string): void {
  const allowed = new Set<string>(API_KEY_SCOPES)
  const requested = scope.split(' ').filter(Boolean)
  if (requested.length === 0 || requested.some((value) => !allowed.has(value))) {
    throw new AuthorizationRequestError('invalid_scope', 'One or more requested scopes are invalid')
  }
}

function validateRequest(params: AuthorizationRequest, client: OAuthClient | null): OAuthClient {
  if (!params.clientId || !params.redirectUri) {
    throw new AuthorizationRequestError('invalid_request', 'Missing client_id or redirect_uri')
  }
  if (params.responseType !== 'code') {
    throw new AuthorizationRequestError(
      'unsupported_response_type',
      'Only code response_type is supported'
    )
  }
  if (!client) throw new AuthorizationRequestError('unauthorized_client', 'Unknown client_id')
  if (!client.redirectUris.includes(params.redirectUri)) {
    throw new AuthorizationRequestError('invalid_request', 'redirect_uri is not registered')
  }
  if (params.codeChallengeMethod !== 'S256' || !PKCE_CHALLENGE.test(params.codeChallenge)) {
    throw new AuthorizationRequestError(
      'invalid_request',
      'A valid S256 PKCE code_challenge is required'
    )
  }
  validateScope(params.scope)
  return client
}

async function validateClientRequest(params: AuthorizationRequest): Promise<void> {
  validateRequest(params, await getOAuthClient(params.clientId))
}

function consentUrl(req: NextRequest, params: AuthorizationRequest): URL {
  const url = new URL('/auth/oauth/authorize', req.nextUrl.origin)
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('scope', params.scope)
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('code_challenge_method', params.codeChallengeMethod)
  if (params.state) url.searchParams.set('state', params.state)
  return url
}

function clientRedirect(params: AuthorizationRequest, values: Record<string, string>): URL {
  const redirect = new URL(params.redirectUri)
  for (const [key, value] of Object.entries(values)) redirect.searchParams.set(key, value)
  if (params.state) redirect.searchParams.set('state', params.state)
  return redirect
}

function requestErrorResponse(error: unknown) {
  if (error instanceof AuthorizationRequestError) {
    return oauthError(error.code, error.message, error.status)
  }
  const message = error instanceof Error ? error.message : 'Authorization request failed'
  return oauthError('server_error', message, 500)
}

export async function GET(req: NextRequest) {
  try {
    const params = queryRequest(req)
    await validateClientRequest(params)

    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const authorizeUrl = consentUrl(req, params)
    if (user) return NextResponse.redirect(authorizeUrl)

    const loginUrl = new URL('/signin', req.nextUrl.origin)
    loginUrl.searchParams.set('redirect', authorizeUrl.pathname + authorizeUrl.search)
    return NextResponse.redirect(loginUrl)
  } catch (error) {
    return requestErrorResponse(error)
  }
}

async function issueCode(params: AuthorizationRequest, userId: string) {
  const code = await createAuthorizationCode({
    clientId: params.clientId,
    userId,
    redirectUri: params.redirectUri,
    scope: params.scope,
    codeChallenge: params.codeChallenge,
    codeChallengeMethod: params.codeChallengeMethod,
  })
  return NextResponse.json({
    redirect_url: clientRedirect(params, { code }).toString(),
    code,
  })
}

export async function POST(req: NextRequest) {
  try {
    const params = await bodyRequest(req)
    await validateClientRequest(params)
    if (params.action !== 'allow' && params.action !== 'deny') {
      return oauthError('invalid_request', 'Action must be allow or deny')
    }

    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return oauthError('unauthorized', 'User must be signed in', 401)

    if (params.action === 'deny') {
      const redirect = clientRedirect(params, {
        error: 'access_denied',
        error_description: 'The user denied the authorization request',
      })
      return NextResponse.json({ redirect_url: redirect.toString() })
    }
    return issueCode(params, user.id)
  } catch (error) {
    return requestErrorResponse(error)
  }
}
