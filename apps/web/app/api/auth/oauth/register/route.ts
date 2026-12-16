/**
 * POST /api/auth/oauth/register — Dynamic Client Registration (RFC 7591).
 *
 * This is the endpoint the discovery document has always implied and never
 * served. `registerOAuthClient` implemented RFC 7591 in lib/mcp/oauth-service,
 * but nothing exposed it over HTTP, and the metadata advertised
 * `/api/auth/agent-register` instead, which is agent registration and requires
 * an existing credential. A host that follows the discovery document therefore
 * had no way to register itself.
 *
 * That single gap blocks three directories at once: ChatGPT needs CIMD or DCR,
 * Claude requires OAuth 2.0 for any authenticated service, and Meta's Muse
 * platform asks whether the server supports dynamic client registration so it
 * knows whether it must allowlist a callback.
 *
 * No allowlisting is needed once this is live: a client that has never seen
 * this server registers itself and gets its own redirect URIs.
 */

import { NextRequest, NextResponse } from 'next/server'
import { registerOAuthClient } from '@/lib/mcp/oauth-service'

export const dynamic = 'force-dynamic'

/** Public clients are the norm for MCP hosts, so `none` is the default. */
const ALLOWED_AUTH_METHODS = new Set(['none', 'client_secret_post', 'client_secret_basic'])
const ALLOWED_GRANT_TYPES = new Set(['authorization_code', 'refresh_token'])
const ALLOWED_RESPONSE_TYPES = new Set(['code'])

/** Enough for a host's callbacks, few enough to stop a bulk-registration drive-by. */
const MAX_REDIRECT_URIS = 5
const MAX_CLIENT_NAME = 120

const RESPONSE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  // A registration response holds a secret. Never cache it, anywhere.
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
}

function registrationError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: RESPONSE_HEADERS }
  )
}

/**
 * Absolute https, or http on loopback for local development. Anything else is
 * either a mistake or an attempt to turn the client into an open redirect.
 */
function isAcceptableRedirectUri(uri: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(uri)
  } catch {
    return false
  }
  if (parsed.protocol === 'https:') return true
  if (parsed.protocol !== 'http:') return false
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname)
}

type Validated<T> = { value: T } | { error: NextResponse }

function stringList(raw: unknown, fallback: string[]): string[] {
  return Array.isArray(raw)
    ? (raw as unknown[]).filter((item): item is string => typeof item === 'string')
    : fallback
}

function validateRedirectUris(raw: unknown): Validated<string[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: registrationError('invalid_redirect_uri', 'redirect_uris is required.') }
  }
  if (raw.length > MAX_REDIRECT_URIS) {
    return {
      error: registrationError(
        'invalid_redirect_uri',
        `At most ${MAX_REDIRECT_URIS} redirect URIs may be registered.`
      ),
    }
  }
  if (!raw.every((uri) => typeof uri === 'string' && isAcceptableRedirectUri(uri))) {
    return {
      error: registrationError(
        'invalid_redirect_uri',
        'Every redirect URI must be absolute https, or http on loopback.'
      ),
    }
  }
  return { value: raw as string[] }
}

function validateAuthMethod(raw: unknown): Validated<string> {
  const authMethod = typeof raw === 'string' ? raw : 'none'
  if (!ALLOWED_AUTH_METHODS.has(authMethod)) {
    return {
      error: registrationError(
        'invalid_client_metadata',
        `token_endpoint_auth_method must be one of: ${[...ALLOWED_AUTH_METHODS].join(', ')}.`
      ),
    }
  }
  return { value: authMethod }
}

function validateGrantTypes(raw: unknown): Validated<string[]> {
  const grantTypes = stringList(raw, ['authorization_code'])
  if (grantTypes.length === 0 || !grantTypes.every((g) => ALLOWED_GRANT_TYPES.has(g))) {
    return {
      error: registrationError(
        'invalid_client_metadata',
        `grant_types must be a subset of: ${[...ALLOWED_GRANT_TYPES].join(', ')}.`
      ),
    }
  }
  return { value: grantTypes }
}

function validateResponseTypes(raw: unknown): Validated<string[]> {
  const responseTypes = stringList(raw, ['code'])
  if (responseTypes.length === 0 || !responseTypes.every((r) => ALLOWED_RESPONSE_TYPES.has(r))) {
    return {
      error: registrationError(
        'invalid_client_metadata',
        'Only response_type "code" is supported.'
      ),
    }
  }
  return { value: responseTypes }
}

function validateClientName(raw: unknown): Validated<string> {
  const rawName = typeof raw === 'string' ? raw.trim() : ''
  if (rawName.length > MAX_CLIENT_NAME) {
    return {
      error: registrationError(
        'invalid_client_metadata',
        `client_name must be ${MAX_CLIENT_NAME} characters or fewer.`
      ),
    }
  }
  return { value: rawName || 'MCP client' }
}

interface ClientMetadata {
  redirectUris: string[]
  authMethod: string
  grantTypes: string[]
  responseTypes: string[]
  clientName: string
}

/** Runs the checks in the order the endpoint has always reported them. */
function validateMetadata(body: Record<string, unknown>): Validated<ClientMetadata> {
  const redirectUris = validateRedirectUris(body.redirect_uris)
  if ('error' in redirectUris) return redirectUris
  const authMethod = validateAuthMethod(body.token_endpoint_auth_method)
  if ('error' in authMethod) return authMethod
  const grantTypes = validateGrantTypes(body.grant_types)
  if ('error' in grantTypes) return grantTypes
  const responseTypes = validateResponseTypes(body.response_types)
  if ('error' in responseTypes) return responseTypes
  const clientName = validateClientName(body.client_name)
  if ('error' in clientName) return clientName
  return {
    value: {
      redirectUris: redirectUris.value,
      authMethod: authMethod.value,
      grantTypes: grantTypes.value,
      responseTypes: responseTypes.value,
      clientName: clientName.value,
    },
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return registrationError('invalid_client_metadata', 'Request body must be valid JSON.')
  }

  const validated = validateMetadata(body)
  if ('error' in validated) return validated.error
  const { redirectUris, authMethod, grantTypes, responseTypes, clientName } = validated.value

  try {
    const client = await registerOAuthClient({
      clientName,
      redirectUris,
      // Registration is unauthenticated by design. A host registers before any
      // user signs in, so there is no user to bind the client to yet.
      isFirstParty: false,
    })

    return NextResponse.json(
      {
        client_id: client.clientId,
        client_secret: client.clientSecret,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: client.clientName,
        redirect_uris: client.redirectUris,
        grant_types: grantTypes,
        response_types: responseTypes,
        token_endpoint_auth_method: authMethod,
        scope:
          'read:stories generate:posts roast:posts manage:sources manage:schedule read:voice manage:voice',
      },
      { status: 201, headers: RESPONSE_HEADERS }
    )
  } catch {
    // Never surface a database error body to an unauthenticated caller.
    return registrationError('server_error', 'Registration failed. Try again.', 500)
  }
}
