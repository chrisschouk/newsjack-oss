import { buildDigestEmail, unsubscribeUrl, type Briefing } from '@/lib/briefing-email'

export interface BriefingRecipient {
  userId: string
  email: string
  teaser: boolean
  industries: string[]
  /** Set for a no-account lead (lib/lead-briefing.ts); accounts use unsubscribeUrl. */
  unsubscribeHref?: string
  /** The reader's plan includes their own voice (tier_limits.has_custom_voice). */
  voiceEligible?: boolean
  /** A lead draft in the reader's voice (lib/briefings/personal-lead.ts). */
  leadDraft?: string
}

export interface BriefingMessage {
  from: string
  to: string
  subject: string
  html: string
  headers: Record<string, string>
}

export type DeliveryOutcome =
  | { kind: 'sent'; userId: string; providerId: string }
  | { kind: 'skipped'; userId: string; reason: 'no_matching_stories' }
  | { kind: 'failed'; userId: string; reason: string }

type SendEmail = (message: BriefingMessage) => Promise<{
  data?: { id?: string } | null
  error?: { message?: string; name?: string } | null
}>

/** Send one digest and report what happened without conflating skips with sends. */
export async function deliverBriefing(
  briefing: Briefing,
  recipient: BriefingRecipient,
  from: string,
  send: SendEmail
): Promise<DeliveryOutcome> {
  const digest = buildDigestEmail(briefing, recipient)
  if (!digest) {
    return { kind: 'skipped', userId: recipient.userId, reason: 'no_matching_stories' }
  }

  try {
    const result = await send({
      from,
      to: recipient.email,
      subject: digest.subject,
      html: digest.html,
      headers: {
        'List-Unsubscribe': `<${recipient.unsubscribeHref ?? unsubscribeUrl(recipient.userId)}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })
    if (result.error) {
      return {
        kind: 'failed',
        userId: recipient.userId,
        reason: result.error.message || result.error.name || 'Email provider refused the request.',
      }
    }
    if (!result.data?.id) {
      return {
        kind: 'failed',
        userId: recipient.userId,
        reason: 'Email provider returned no delivery identifier.',
      }
    }
    return { kind: 'sent', userId: recipient.userId, providerId: result.data.id }
  } catch (error) {
    return {
      kind: 'failed',
      userId: recipient.userId,
      reason: error instanceof Error ? error.message : 'Email provider request failed.',
    }
  }
}
