import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const metadata = {
    issuer: 'https://newsjack.cc',
    authorization_endpoint: 'https://newsjack.cc/api/auth/oauth/authorize',
    token_endpoint: 'https://newsjack.cc/api/auth/oauth/token',
    revocation_endpoint: 'https://newsjack.cc/api/auth/oauth/revoke',
    registration_endpoint: 'https://newsjack.cc/api/auth/oauth/register',
    scopes_supported: [
      'read:stories',
      'generate:posts',
      'roast:posts',
      'manage:sources',
      'manage:schedule',
      'read:voice',
      'manage:voice',
      'offline_access',
    ],
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token', 'client_credentials'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    service_documentation: 'https://newsjack.cc/docs/mcp',
    agent_auth: {
      register_uri: 'https://newsjack.cc/api/auth/agent-register',
      supported_identity_types: ['service_account', 'user_delegated', 'ai_agent'],
      supported_credential_types: ['api_key', 'bearer_token', 'oauth2'],
      revocation_url: 'https://newsjack.cc/api/auth/oauth/revoke',
      api_key_management_url: 'https://newsjack.cc/dashboard/settings/destinations',
    },
  }

  return NextResponse.json(metadata, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
