import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { toConnectedAccount } from '@/lib/social/accounts'
import { loadLinkedInConfig } from '@/lib/social/linkedin'
import { tokenCryptoAvailable } from '@/lib/social/crypto'

/**
 * GET /api/social/accounts — which accounts this user has connected.
 * DELETE /api/social/accounts?provider=linkedin — disconnect one.
 *
 * The select names its columns rather than using `*`. The token columns sit in
 * the same table and RLS in Postgres is per row, not per column, so `*` here
 * would hand the browser ciphertext it has no reason to hold.
 */

// expires_at and refresh_token_enc join the select because a connection's
// health depends on them, but neither leaves this file: toConnectedAccount
// reduces the refresh token to a boolean and the expiry to a verdict.
const SAFE_COLUMNS = 'provider, display_name, created_at, invalid_at, expires_at, refresh_token_enc'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const { data, error } = await supabase
    .from('social_accounts')
    .select(SAFE_COLUMNS)
    .eq('user_id', user.id)

  if (error) {
    console.error('[social/accounts]', error)
    return NextResponse.json({ error: 'Could not read connected accounts' }, { status: 500 })
  }

  return NextResponse.json({
    accounts: (data ?? []).map((row) => {
      const record = row as Record<string, unknown>
      return toConnectedAccount({
        provider: record.provider as 'linkedin',
        display_name: record.display_name as string | null,
        created_at: record.created_at as string,
        invalid_at: record.invalid_at as string | null,
        expires_at: record.expires_at as string | null,
        has_refresh_token: Boolean(record.refresh_token_enc),
      })
    }),
    // Whether the deployment can offer LinkedIn at all, so the UI shows a
    // reason rather than a button that 503s.
    available: Boolean(loadLinkedInConfig()) && tokenCryptoAvailable(),
  })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const provider = new URL(request.url).searchParams.get('provider')
  if (provider !== 'linkedin') {
    return NextResponse.json({ error: 'Unknown provider' }, { status: 400 })
  }

  // RLS scopes this to the user's own row; the user_id filter is belt and
  // braces rather than the only guard.
  const { error } = await supabase
    .from('social_accounts')
    .delete()
    .eq('user_id', user.id)
    .eq('provider', provider)

  if (error) {
    console.error('[social/accounts] delete', error)
    return NextResponse.json({ error: 'Could not disconnect the account' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
