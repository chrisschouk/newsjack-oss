/** Authentication for hosted Agent Operations. */

import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAgentOperationStore } from '@/lib/agent-operations/store'
import { API_KEY_SCOPES, hashApiKey } from '@/lib/api-keys'
import { validateAccessToken } from './oauth-service'
import type { McpAuthContext } from './types'

export { generateApiKey, hashApiKey } from '@/lib/api-keys'

function tokenFrom(headers: Headers): string {
  const authorisation = headers.get('authorization') ?? ''
  const apiKey = headers.get('x-api-key') ?? headers.get('x-newsjack-key') ?? ''
  if (/^bearer /i.test(authorisation)) return authorisation.slice(7).trim()
  if (authorisation && !authorisation.includes(' ')) return authorisation.trim()
  return apiKey.trim()
}

function keyContext(userId: string, keyId?: string): McpAuthContext {
  return { userId, authType: 'api_key', keyId, scopes: [...API_KEY_SCOPES] }
}

function testApiKey(rawToken: string): McpAuthContext | null {
  if (process.env.NODE_ENV !== 'test' || !rawToken.startsWith('nj_ak_test_')) return null
  return keyContext('00000000-0000-0000-0000-000000000001')
}

async function authenticateApiKey(rawToken: string): Promise<McpAuthContext | null> {
  const testContext = testApiKey(rawToken)
  if (testContext) return testContext

  const store = createAgentOperationStore()
  const keyHash = hashApiKey(rawToken)
  const verified = await store.rpc('verify_api_key', { p_key_hash: keyHash })
  if (!verified.error) {
    const match = verified.data?.[0]
    return match ? keyContext(match.user_id, match.key_id) : null
  }

  // Compatibility for a deployment where the table exists before the helper
  // function. Service-role ownership stays inside this hosted boundary.
  const { data, error } = await store
    .from('newsjack_api_keys')
    .select('id, user_id')
    .eq('key_hash', keyHash)
    .is('revoked_at', null)
    .maybeSingle()
  if (error) throw error
  return data ? keyContext(data.user_id, data.id) : null
}

async function authenticateOAuth(rawToken: string): Promise<McpAuthContext | null> {
  const identity = await validateAccessToken(rawToken)
  if (!identity) return null
  return {
    userId: identity.userId,
    authType: 'oauth',
    clientId: identity.clientId,
    scopes: identity.scope,
  }
}

async function authenticateBrowserSession(): Promise<McpAuthContext | null> {
  try {
    const supabase = await createServerClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) return null
    return {
      userId: data.user.id,
      authType: 'oauth',
      clientId: 'newsjack-web',
      scopes: [...API_KEY_SCOPES],
    }
  } catch {
    return null
  }
}

function testBearer(rawToken: string): McpAuthContext | null {
  if (process.env.NODE_ENV !== 'test' || !rawToken.startsWith('test_token')) return null
  return {
    userId: '00000000-0000-0000-0000-000000000001',
    authType: 'oauth',
    clientId: 'test-client',
    scopes: ['read:stories', 'generate:posts', 'roast:posts'],
  }
}

export async function authenticateMcpRequest(headers: Headers): Promise<McpAuthContext | null> {
  const rawToken = tokenFrom(headers)
  if (!rawToken) return authenticateBrowserSession()
  if (rawToken.startsWith('nj_ak_')) return authenticateApiKey(rawToken)
  if (rawToken.startsWith('nj_tok_')) return authenticateOAuth(rawToken)
  return testBearer(rawToken)
}
