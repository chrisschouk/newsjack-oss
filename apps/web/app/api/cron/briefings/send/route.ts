/**
 * Morning angles digest sender. Runs after /api/cron/briefings/refresh.
 *
 * Recipients:
 * - Tiers with tier_limits.has_email_alerts: auto-enrolled (skip anyone whose
 *   email_subscriptions row says 'unsubscribed')
 * - Free tier: only users whose email_subscriptions row says 'subscribed'
 *   (opt-in teaser: top story + upgrade CTA)
 *
 * - No-account leads in lead_captures (source LEAD_BRIEFING_SOURCE) who have
 *   not unsubscribed: the same teaser, with a signed unsubscribe link that needs
 *   no login (lib/lead-briefing.ts). An address already covered by an account
 *   gets one copy, through the account.
 *
 * Stories are filtered to each user's industries when they match.
 *
 * Readers whose plan includes a custom voice and who have saved one get the
 * lead draft rewritten in that voice for their own lead story
 * (lib/briefings/personal-lead.ts). Anyone else, or any failure, keeps the
 * shared house draft.
 *
 * Auth: CRON_SECRET bearer token, same as the refresh cron.
 */

import { emailFrom } from '@/lib/site'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { Resend } from 'resend'
import { loadBriefing } from '@/lib/briefings-server'
import { reportCronFailure } from '@/lib/cron-report'
import { requireCronAuth } from '@/lib/cron-auth'
import {
  deliverBriefing,
  type BriefingRecipient,
  type DeliveryOutcome,
} from '@/lib/briefing-delivery'
import type { Briefing } from '@/lib/briefing-email'
import { LEAD_BRIEFING_SOURCE, leadRecipients, type LeadRow } from '@/lib/lead-briefing'
import { withPersonalLeadDrafts } from '@/lib/briefings/personal-lead'
import { generateLeadDraft } from '@/lib/briefings/drafting'
import { fetchArticleText } from '@/lib/briefings/article-text'
import { getVoiceProfile } from '@/lib/voice'

// Personal lead drafts add a model call or two per voiced reader.
export const maxDuration = 300

const FROM = emailFrom()
const BATCH_SIZE = 25

type AdminSupabase = SupabaseClient<Database>
type SubscriptionRow = {
  user_id: string
  tier: string
  profiles: { email: string } | { email: string }[] | null
}
type DeliveryCounts = { sent: number; skipped: number; failed: number }

function profileEmail(profiles: SubscriptionRow['profiles']): string | null {
  const profile = Array.isArray(profiles) ? profiles[0] : profiles
  return profile?.email ?? null
}

async function loadRecipients(supabase: AdminSupabase): Promise<BriefingRecipient[]> {
  const [tiersResult, subscriptionsResult, preferencesResult, industriesResult] = await Promise.all(
    [
      supabase.from('tier_limits').select('tier, has_email_alerts, has_custom_voice'),
      supabase.from('subscriptions').select('user_id, tier, profiles!inner(email)'),
      supabase.from('email_subscriptions').select('user_id, status'),
      supabase.from('user_industries').select('user_id, industry_slug').eq('is_active', true),
    ]
  )

  const error =
    tiersResult.error ??
    subscriptionsResult.error ??
    preferencesResult.error ??
    industriesResult.error
  if (error) throw new Error(error.message)

  const tiers = tiersResult.data ?? []
  const alertTiers = new Set(tiers.filter((row) => row.has_email_alerts).map((row) => row.tier))
  const voiceTiers = new Set(tiers.filter((row) => row.has_custom_voice).map((row) => row.tier))
  const preferences = new Map(
    (preferencesResult.data ?? []).map((row) => [row.user_id, row.status])
  )
  const industries = groupIndustries(industriesResult.data ?? [])
  const tierByUser = new Map(
    ((subscriptionsResult.data ?? []) as unknown as SubscriptionRow[]).map((row) => [
      row.user_id,
      row.tier,
    ])
  )

  return selectRecipients(
    (subscriptionsResult.data ?? []) as unknown as SubscriptionRow[],
    alertTiers,
    preferences,
    industries
  ).map((recipient) => ({
    ...recipient,
    voiceEligible: voiceTiers.has(tierByUser.get(recipient.userId) ?? ''),
  }))
}

function groupIndustries(rows: Array<{ user_id: string; industry_slug: string }>) {
  const byUser = new Map<string, string[]>()
  for (const row of rows) {
    const values = byUser.get(row.user_id) ?? []
    values.push(row.industry_slug)
    byUser.set(row.user_id, values)
  }
  return byUser
}

function recipientFor(
  subscription: SubscriptionRow,
  alertTiers: Set<string>,
  preferences: Map<string, string>,
  industries: Map<string, string[]>
): BriefingRecipient | null {
  const email = profileEmail(subscription.profiles)
  if (!email) return null

  const preference = preferences.get(subscription.user_id)
  const hasAlerts = alertTiers.has(subscription.tier)
  if (hasAlerts && preference === 'unsubscribed') return null
  if (!hasAlerts && preference !== 'subscribed') return null

  return {
    userId: subscription.user_id,
    email,
    teaser: !hasAlerts,
    industries: industries.get(subscription.user_id) ?? [],
  }
}

function selectRecipients(
  subscriptions: SubscriptionRow[],
  alertTiers: Set<string>,
  preferences: Map<string, string>,
  industries: Map<string, string[]>
): BriefingRecipient[] {
  return subscriptions
    .map((subscription) => recipientFor(subscription, alertTiers, preferences, industries))
    .filter((recipient): recipient is BriefingRecipient => recipient !== null)
}

async function loadLeadRecipients(
  supabase: AdminSupabase,
  accounts: BriefingRecipient[]
): Promise<BriefingRecipient[]> {
  const { data, error } = await supabase
    .from('lead_captures')
    .select('id, email, metadata')
    .eq('source', LEAD_BRIEFING_SOURCE)
  if (error) throw new Error(error.message)
  const accountEmails = new Set(accounts.map((recipient) => recipient.email.toLowerCase()))
  return leadRecipients((data ?? []) as LeadRow[], accountEmails)
}

function recordOutcome(counts: DeliveryCounts, outcome: DeliveryOutcome): void {
  counts[outcome.kind] += 1
  if (outcome.kind === 'sent') {
    console.info(`[briefings/send] sent to ${outcome.userId}; provider id ${outcome.providerId}`)
  }
  if (outcome.kind === 'failed') {
    console.error(`[briefings/send] failed for ${outcome.userId}:`, outcome.reason)
  }
}

async function deliverRecipients(
  recipients: BriefingRecipient[],
  briefing: Briefing,
  resend: Resend
): Promise<DeliveryCounts> {
  const counts: DeliveryCounts = { sent: 0, skipped: 0, failed: 0 }
  for (let index = 0; index < recipients.length; index += BATCH_SIZE) {
    const batch = recipients.slice(index, index + BATCH_SIZE)
    const outcomes = await Promise.all(
      batch.map((recipient) =>
        deliverBriefing(briefing, recipient, FROM, (message, idempotencyKey) =>
          resend.emails.send(message, { idempotencyKey })
        )
      )
    )
    outcomes.forEach((outcome) => recordOutcome(counts, outcome))
  }
  return counts
}

/** A refused email is a 500 and a report. It used to be a number in a 200 nobody read. */
async function deliveryResponse(
  date: string,
  recipients: BriefingRecipient[],
  counts: DeliveryCounts
): Promise<NextResponse> {
  const failed = counts.failed > 0
  if (failed) {
    const summary = `${counts.failed} of ${recipients.length} briefing emails failed`
    await reportCronFailure('briefings/send', new Error(summary))
  }
  return NextResponse.json(
    {
      ok: !failed,
      date,
      recipients: recipients.length,
      personalLeadDrafts: recipients.filter((recipient) => recipient.leadDraft).length,
      ...counts,
    },
    { status: failed ? 500 : 200 }
  )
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
  let briefing: Briefing | undefined
  try {
    briefing = await loadBriefing(today).catch(() => loadBriefing(today))
  } catch (error) {
    await reportCronFailure('briefings/send', error)
    return NextResponse.json({ error: 'Could not read the briefing.' }, { status: 500 })
  }
  if (!briefing) {
    const reason = `no briefing for ${today}`
    await reportCronFailure('briefings/send', new Error(`Nobody was emailed: ${reason}`))
    return NextResponse.json({ skipped: true, reason })
  }

  const supabase = createClient<Database>(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
  const resend = new Resend(resendKey)

  let recipients: BriefingRecipient[]
  try {
    const accounts = await loadRecipients(supabase)
    recipients = [...accounts, ...(await loadLeadRecipients(supabase, accounts))]
  } catch (error) {
    await reportCronFailure('briefings/send', error)
    const message = error instanceof Error ? error.message : 'Could not load briefing recipients.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
  recipients = await withPersonalLeadDrafts(briefing, recipients, {
    loadVoice: (userId) => getVoiceProfile(supabase, userId),
    fetchArticle: async (url) => {
      const article = await fetchArticleText(url)
      return article.status === 'fetched' ? article.text : undefined
    },
    draft: generateLeadDraft,
  })
  const counts = await deliverRecipients(recipients, briefing, resend)
  return deliveryResponse(today, recipients, counts)
}
