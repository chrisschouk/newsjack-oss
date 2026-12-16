import { NextRequest, NextResponse } from 'next/server'
import {
  exchangeCodeForTokens,
  issueClientCredentialsToken,
  refreshAccessToken,
  type OAuthTokenResponse,
} from '@/lib/mcp/oauth-service'

export const dynamic = 'force-dynamic'

type TokenParams = Record<string, string>

async function readTokenParams(request: NextRequest): Promise<TokenParams> {
  const contentType = request.headers.get('content-type') ?? ''
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const form = await request.formData()
    return Object.fromEntries(Array.from(form.entries(), ([key, value]) => [key, value.toString()]))
  }

  const value = await request.json().catch(() => ({}))
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  )
}

function withBasicCredentials(params: TokenParams, authorisation: string | null): TokenParams {
  if (!authorisation?.startsWith('Basic ')) return params
  const [clientId, clientSecret] = Buffer.from(authorisation.slice(6), 'base64')
    .toString('utf8')
    .split(':', 2)
  return {
    ...params,
    client_id: params.client_id || clientId,
    client_secret: params.client_secret || clientSecret,
  }
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status })
}

function tokenResponse(token: OAuthTokenResponse) {
  return NextResponse.json(token, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Pragma: 'no-cache',
    },
  })
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

async function exchangeAuthorisationCode(params: TokenParams) {
  const {
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  } = params
  if (!code || !clientId || !redirectUri || !codeVerifier) {
    return oauthError('invalid_request', 'Missing code, client_id, redirect_uri, or code_verifier')
  }
  try {
    return tokenResponse(await exchangeCodeForTokens({ code, clientId, redirectUri, codeVerifier }))
  } catch (error) {
    return oauthError('invalid_grant', errorMessage(error, 'Authorization code exchange failed'))
  }
}

async function exchangeRefreshToken(params: TokenParams) {
  const { refresh_token: refreshToken, client_id: clientId } = params
  if (!refreshToken || !clientId) {
    return oauthError('invalid_request', 'Missing refresh_token or client_id')
  }
  try {
    return tokenResponse(await refreshAccessToken({ refreshToken, clientId }))
  } catch (error) {
    return oauthError('invalid_grant', errorMessage(error, 'Refresh token exchange failed'))
  }
}

async function exchangeClientCredentials(params: TokenParams) {
  const { client_id: clientId, client_secret: clientSecret, scope } = params
  if (!clientId || !clientSecret) {
    return oauthError('invalid_client', 'Client credentials are required', 401)
  }
  try {
    return tokenResponse(await issueClientCredentialsToken({ clientId, clientSecret, scope }))
  } catch (error) {
    const message = errorMessage(error, 'Client authentication failed')
    const invalidScope = message.startsWith('invalid_scope:')
    return oauthError(
      invalidScope ? 'invalid_scope' : 'invalid_client',
      message.replace(/^[a-z_]+:\s*/, ''),
      invalidScope ? 400 : 401
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const params = withBasicCredentials(
      await readTokenParams(request),
      request.headers.get('authorization')
    )
    switch (params.grant_type) {
      case 'authorization_code':
        return exchangeAuthorisationCode(params)
      case 'refresh_token':
        return exchangeRefreshToken(params)
      case 'client_credentials':
        return exchangeClientCredentials(params)
      case undefined:
        return oauthError('invalid_request', 'Missing grant_type parameter')
      default:
        return oauthError(
          'unsupported_grant_type',
          `Grant type '${params.grant_type}' is not supported`
        )
    }
  } catch (error) {
    return oauthError('server_error', errorMessage(error, 'Token endpoint failed'), 500)
  }
}
