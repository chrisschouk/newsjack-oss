import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { runScan } from '@/lib/engine/scan'
import { requireCronAuth } from '@/lib/cron-auth'

export const runtime = 'nodejs'

/**
 * The ceiling this plan allows, matching /api/generate.
 *
 * Stated rather than inherited: this endpoint returned 504 thirty-three times
 * in twenty-four hours and is the only route in the product that has ever timed
 * out. The parallel feed fetch below is the actual fix; this is the headroom
 * that stops a slow news day from eating the Refresh button again.
 *
 * Do not lower it to something that sounds safe. The daily briefing cron writes
 * its row about four minutes after firing, so the platform limit here is
 * already minutes, and naming a smaller number would cut the budget rather than
 * raise it.
 */
export const maxDuration = 300

// A manual refresh runs the same feed fetch and LLM scoring as the cron, so it
// is not free. One per user per minute is enough to feel responsive without
// letting a bored tab loop it.
const MANUAL_SCAN_COOLDOWN_MS = 60_000

// Cron entry point: scans every active industry for every subscriber.
export async function GET(request: Request) {
  const authError = requireCronAuth(request)
  if (authError) return authError

  try {
    const result = await runScan()
    return NextResponse.json(result)
  } catch (error) {
    console.error('Engine scan error:', error)
    return NextResponse.json({ error: 'Scan failed' }, { status: 500 })
  }
}

// Manual refresh from the stories page. Signed-in users only, scoped to their
// own industries, rate-limited per user.
export async function POST() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }

  // Read and write the cooldown stamp with the service role. The user owns the
  // profile row, so an RLS-scoped client would let them clear their own limit.
  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: profile } = await admin
    .from('profiles')
    .select('last_manual_scan_at')
    .eq('id', user.id)
    .maybeSingle()

  const last = profile?.last_manual_scan_at ? new Date(profile.last_manual_scan_at).getTime() : 0
  const waitMs = last + MANUAL_SCAN_COOLDOWN_MS - Date.now()

  if (waitMs > 0) {
    return NextResponse.json(
      {
        error: 'Just refreshed',
        retryInSeconds: Math.ceil(waitMs / 1000),
      },
      { status: 429 }
    )
  }

  // Stamp before scanning, not after. A scan can take tens of seconds, and
  // stamping afterwards would leave the window open for the whole run.
  await admin
    .from('profiles')
    .update({ last_manual_scan_at: new Date().toISOString() })
    .eq('id', user.id)

  try {
    const result = await runScan({ onlyUserId: user.id })
    return NextResponse.json(result)
  } catch (error) {
    console.error('Manual scan error:', error)
    // Hand the cooldown back. Stamping up front stops a loop, but keeping the
    // stamp after a failure means the retry is refused too: the user pressed
    // Refresh, watched it fail, pressed it again and was told they had already
    // refreshed. A scan that produced nothing has not used its turn.
    await admin
      .from('profiles')
      .update({ last_manual_scan_at: profile?.last_manual_scan_at ?? null })
      .eq('id', user.id)
    return NextResponse.json({ error: 'Refresh failed' }, { status: 500 })
  }
}
