/**
 * The signed-in user's own morning-email preference (lib/briefing-optin.ts).
 * Writes go through the user's session, so RLS limits them to their own row.
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { briefingSubscriptionRow, readBriefingStatus } from '@/lib/briefing-optin'

const bodySchema = z.object({ subscribed: z.boolean() })

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data } = await supabase
    .from('email_subscriptions')
    .select('status')
    .eq('user_id', user.id)
    .maybeSingle()
  return NextResponse.json({ status: readBriefingStatus(data) })
}

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const row = briefingSubscriptionRow(user, parsed.data.subscribed)
  if (!row)
    return NextResponse.json({ error: 'Your account has no email address.' }, { status: 400 })

  const { error } = await supabase
    .from('email_subscriptions')
    .upsert(row, { onConflict: 'user_id' })
  if (error) {
    console.error('[briefing-email] save failed', error.message)
    return NextResponse.json({ error: 'Could not save that. Try again.' }, { status: 503 })
  }
  return NextResponse.json({ status: row.status })
}
