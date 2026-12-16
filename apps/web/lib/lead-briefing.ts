/**
 * The free morning briefing for people with no account.
 *
 * A visitor leaves an email on the roast result, the briefings page or the
 * answer-engine band. They are stored in `lead_captures` under
 * {@link LEAD_BRIEFING_SOURCE}, and the morning send cron mails them the lead
 * story alongside account holders. No new table: the industry and any
 * unsubscribe are kept in the row's `metadata`.
 *
 * Their unsubscribe link has to work without a login, so it carries the lead
 * id and an HMAC of it (the same secret the account links use, over a
 * `lead:` prefix so a lead token can never unsubscribe an account).
 */

import { unsubscribeToken, verifyUnsubscribeToken } from '@/lib/email/builders'
import { isIndustrySlug, type IndustrySlug } from '@/lib/domain/industries'
import type { BriefingRecipient } from '@/lib/briefing-delivery'
import { siteUrl } from '@/lib/site'

import { LEAD_BRIEFING_SOURCE, type LeadSurface } from '@/lib/lead-briefing-shared'

export { LEAD_BRIEFING_SOURCE, LEAD_SURFACES, type LeadSurface } from '@/lib/lead-briefing-shared'

export interface LeadBriefingMetadata {
  industry: IndustrySlug
  surface?: LeadSurface
  answer_engine?: string | null
  unsubscribed_at?: string | null
}

export interface LeadRow {
  id: string
  email: string
  metadata: unknown
}

function leadKey(leadId: string): string {
  return `lead:${leadId}`
}

export function leadUnsubscribeUrl(leadId: string): string {
  const id = encodeURIComponent(leadId)
  return `${siteUrl()}/api/email/unsubscribe?lead=${id}&t=${unsubscribeToken(leadKey(leadId))}`
}

export function verifyLeadUnsubscribe(leadId: string, token: string): boolean {
  return Boolean(leadId) && verifyUnsubscribeToken(leadKey(leadId), token)
}

/** Reads a row's metadata, defaulting the industry to music (the public briefing's beat). */
export function readLeadMetadata(metadata: unknown): LeadBriefingMetadata {
  const raw = (metadata && typeof metadata === 'object' ? metadata : {}) as Record<string, unknown>
  const industry = isIndustrySlug(raw.industry) ? raw.industry : 'music'
  const unsubscribed = typeof raw.unsubscribed_at === 'string' ? raw.unsubscribed_at : null
  return { ...(raw as Partial<LeadBriefingMetadata>), industry, unsubscribed_at: unsubscribed }
}

/** The metadata written when a lead unsubscribes; everything else is kept. */
export function unsubscribedMetadata(metadata: unknown, now: Date): LeadBriefingMetadata {
  return { ...readLeadMetadata(metadata), unsubscribed_at: now.toISOString() }
}

/** The metadata written when a lead signs up, or signs up again after leaving. */
export function subscribedMetadata(
  metadata: unknown,
  input: { industry: IndustrySlug; surface?: LeadSurface; answerEngine?: string | null }
): LeadBriefingMetadata {
  return {
    ...readLeadMetadata(metadata),
    industry: input.industry,
    surface: input.surface,
    answer_engine: input.answerEngine ?? null,
    unsubscribed_at: null,
  }
}

/**
 * Leads still subscribed, as briefing recipients. Anyone whose address is
 * already getting the briefing through an account is left out, so nobody
 * receives two copies.
 */
export function leadRecipients(rows: LeadRow[], accountEmails: Set<string>): BriefingRecipient[] {
  const seen = new Set<string>()
  const recipients: BriefingRecipient[] = []
  for (const row of rows) {
    const email = row.email.trim().toLowerCase()
    const meta = readLeadMetadata(row.metadata)
    if (!email || meta.unsubscribed_at || accountEmails.has(email) || seen.has(email)) continue
    seen.add(email)
    recipients.push({
      userId: leadKey(row.id),
      email,
      teaser: true,
      industries: [meta.industry],
      unsubscribeHref: leadUnsubscribeUrl(row.id),
    })
  }
  return recipients
}

/** The one confirmation email a new lead gets, in plain text. */
export function leadWelcomeText(leadId: string, sendTimeUtc: string): string {
  return [
    'Hi,',
    '',
    `You're on the NewsJack morning briefing. From tomorrow, the lead music-industry story worth a post arrives at ${sendTimeUtc} UTC, with the angle and how long the window is likely to stay open.`,
    '',
    `Today's briefing is already up: ${siteUrl()}/briefings`,
    '',
    `One click stops it at any time: ${leadUnsubscribeUrl(leadId)}`,
    '',
    'Chris',
    'NewsJack, Total Audio Promo',
  ].join('\n')
}
