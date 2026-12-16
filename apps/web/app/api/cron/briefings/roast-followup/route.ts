/**
 * Roast follow-up sender. Runs after the digest send each morning.
 *
 * Targets signed-in users whose FIRST roast happened yesterday (UTC), so each
 * user receives exactly one follow-up ever, without needing a sent-log table:
 * the window moves daily and a first roast only falls in it once.
 *
 * Users already receiving the morning digest are excluded; the follow-up
 * duplicates its content. Auth mirrors the other briefing crons.
 */

import { emailFrom } from '@/lib/site'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { Resend } from 'resend'
import type { Briefing } from '@/lib/briefings-data'
import { getBriefingByDate } from '@/lib/briefings-server'
import { unsubscribeUrl } from '@/lib/briefing-email'
import {
  buildRoastFollowupEmail,
  selectRoastFollowupRecipients,
  type RoastFollowupCandidate,
} from '@/lib/email/roast-followup'
import { requireCronAuth } from '@/lib/cron-auth'

const FROM = emailFrom()
const BATCH_SIZE = 25

function windowBounds(now: Date): { start: string; end: string } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000)
  return { start: start.toISOString(), end: end.toISOString() }
}

/** Signed-in users who roasted inside the window, deduplicated. */
async function loadWindowUsers(
  supabase: SupabaseClient,
  start: string,
  end: string
): Promise<{ users: string[]; error?: string }> {
  const { data, error } = await supabase
    .from('post_roasts')
    .select('user_id')
    .not('user_id', 'is', null)
    .gte('created_at', start)
    .lt('created_at', end)
  if (error) return { users: [], error: error.message }
  return { users: [...new Set((data ?? []).map((r) => r.user_id as string))] }
}

/** Build follow-up candidates for the window users, with tier and digest state. */
async function loadCandidates(
  supabase: SupabaseClient,
  windowUsers: string[],
  windowStart: string
): Promise<{ candidates: RoastFollowupCandidate[]; alertTiers: Set<string> }> {
  const { data: earlier } = await supabase
    .from('post_roasts')
    .select('user_id')
    .in('user_id', windowUsers)
    .lt('created_at', windowStart)
  const notFirst = new Set((earlier ?? []).map((r) => r.user_id as string))

  const { data: tierRows } = await supabase.from('tier_limits').select('tier, has_email_alerts')
  const alertTiers = new Set(
    (tierRows ?? []).filter((t) => t.has_email_alerts).map((t) => t.tier as string)
  )

  const { data: subs } = await supabase
    .from('subscriptions')
    .select('user_id, tier, profiles!inner(email)')
    .in('user_id', windowUsers)
  const { data: prefs } = await supabase
    .from('email_subscriptions')
    .select('user_id, status')
    .in('user_id', windowUsers)
  const prefByUser = new Map((prefs ?? []).map((p) => [p.user_id as string, p.status as string]))

  const candidates: RoastFollowupCandidate[] = []
  for (const sub of subs ?? []) {
    const userId = sub.user_id as string
    const email = (sub.profiles as unknown as { email: string } | null)?.email
    if (!email) continue
    candidates.push({
      userId,
      email,
      tier: sub.tier as string,
      digestStatus: prefByUser.get(userId),
      firstRoastInWindow: !notFirst.has(userId),
    })
  }
  return { candidates, alertTiers }
}

async function sendFollowups(
  resend: Resend,
  briefing: Briefing,
  recipients: RoastFollowupCandidate[]
): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE)
    const results = await Promise.allSettled(
      batch.map(async ({ userId, email }) => {
        const message = buildRoastFollowupEmail(briefing, userId)
        if (!message) return
        await resend.emails.send({
          from: FROM,
          to: email,
          subject: message.subject,
          html: message.html,
          headers: {
            'List-Unsubscribe': `<${unsubscribeUrl(userId)}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        })
      })
    )
    for (const r of results) {
      if (r.status === 'fulfilled') sent += 1
      else {
        failed += 1
        console.error('[briefings/roast-followup] send failed:', r.reason)
      }
    }
  }
  return { sent, failed }
}

export async function GET(req: NextRequest) {
  const authError = requireCronAuth(req)
  if (authError) return authError

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const resendKey = process.env.RESEND_API_KEY
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: 'missing supabase env' }, { status: 500 })
  }
  if (!resendKey) {
    return NextResponse.json({ skipped: true, reason: 'RESEND_API_KEY not set' })
  }

  const today = new Date().toISOString().slice(0, 10)
  const briefing = await getBriefingByDate(today)
  if (!briefing) {
    return NextResponse.json({ skipped: true, reason: `no briefing for ${today}` })
  }

  const supabase = createClient<Database>(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
  const { start, end } = windowBounds(new Date())

  const { users: windowUsers, error: usersError } = await loadWindowUsers(supabase, start, end)
  if (usersError) {
    return NextResponse.json({ error: usersError }, { status: 500 })
  }
  if (windowUsers.length === 0) {
    return NextResponse.json({ ok: true, date: today, recipients: 0, sent: 0, failed: 0 })
  }

  const { candidates, alertTiers } = await loadCandidates(supabase, windowUsers, start)
  const recipients = selectRoastFollowupRecipients(candidates, alertTiers)
  const { sent, failed } = await sendFollowups(new Resend(resendKey), briefing, recipients)

  return NextResponse.json({
    ok: true,
    date: today,
    recipients: recipients.length,
    sent,
    failed,
  })
}
