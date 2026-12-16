import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAgentOperationStore } from '@/lib/agent-operations/store'
import { API_KEY_SCOPES, createApiKey, listApiKeys, revokeApiKey } from '@/lib/api-keys'
import { registerOAuthClient } from '@/lib/mcp/oauth-service'

const RegistrationSchema = z
  .object({
    agent_name: z.string().optional(),
    name: z.string().optional(),
  })
  .strict()

const RevocationSchema = z.object({ key_id: z.string().uuid() }).strict()

const OAuthClientRegistrationSchema = z
  .object({
    client_name: z.string().trim().min(1).max(80),
    redirect_uris: z.array(z.string().url()).min(1).max(10),
  })
  .strict()

async function authenticatedUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

export async function GET() {
  const { supabase, user } = await authenticatedUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  try {
    return NextResponse.json({ keys: await listApiKeys(supabase, user.id) })
  } catch (error) {
    console.error('[api-keys] list failed:', error)
    return NextResponse.json({ error: 'Failed to list API keys' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { user } = await authenticatedUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  try {
    const body = await request.json().catch(() => ({}))
    const oauthRegistration = OAuthClientRegistrationSchema.safeParse(body)
    if (oauthRegistration.success) {
      const client = await registerOAuthClient({
        clientName: oauthRegistration.data.client_name,
        redirectUris: oauthRegistration.data.redirect_uris,
        userId: user.id,
      })
      return NextResponse.json(
        {
          client_id: client.clientId,
          client_secret: client.clientSecret,
          client_name: client.clientName,
          redirect_uris: client.redirectUris,
          token_endpoint_auth_method: 'client_secret_basic',
        },
        { status: 201 }
      )
    }

    const parsed = RegistrationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid API key request' }, { status: 400 })
    }
    const agentName = parsed.data.agent_name ?? parsed.data.name ?? 'AI Agent'
    const created = await createApiKey(createAgentOperationStore(), user.id, agentName)

    return NextResponse.json(
      {
        success: true,
        agent_name: agentName,
        api_key: created.rawKey,
        key: created.key,
        token_type: 'Bearer',
        message: 'API key created. Save it now because it cannot be shown again.',
        scopes: API_KEY_SCOPES,
      },
      { status: 201 }
    )
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid API key label' }, { status: 400 })
    }
    console.error('[api-keys] creation failed:', error)
    return NextResponse.json({ error: 'Failed to create API key' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { supabase, user } = await authenticatedUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const parsed = RevocationSchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid API key identifier' }, { status: 400 })
  }

  try {
    const revoked = await revokeApiKey(supabase, user.id, parsed.data.key_id)
    if (!revoked) return NextResponse.json({ error: 'API key not found' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[api-keys] revocation failed:', error)
    return NextResponse.json({ error: 'Failed to revoke API key' }, { status: 500 })
  }
}
