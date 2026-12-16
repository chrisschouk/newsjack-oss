/**
 * The free tier's morning email, opted into by the user.
 *
 * The send cron (`api/cron/briefings/send`) mails a free account the lead
 * story only when its `email_subscriptions` row says 'subscribed'. Until
 * November 2026 nothing in the app wrote that row, so no free user could ever
 * receive a briefing. This builds the row; the route writes it with the user's
 * own session, which the table's RLS policy allows.
 */

export type BriefingEmailStatus = 'subscribed' | 'unsubscribed'

export interface BriefingSubscriptionRow {
  user_id: string
  email: string
  status: BriefingEmailStatus
  source: 'optin'
  updated_at: string
}

export function briefingSubscriptionRow(
  user: { id: string; email?: string | null },
  subscribed: boolean,
  now: Date = new Date()
): BriefingSubscriptionRow | null {
  const email = user.email?.trim()
  if (!email) return null
  return {
    user_id: user.id,
    email,
    status: subscribed ? 'subscribed' : 'unsubscribed',
    source: 'optin',
    updated_at: now.toISOString(),
  }
}

/** The status a user sees: no row means not subscribed on the free plan. */
export function readBriefingStatus(
  row: { status: string } | null | undefined
): BriefingEmailStatus {
  return row?.status === 'subscribed' ? 'subscribed' : 'unsubscribed'
}
