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
  | { kind: 'skipped'; userId: string; reason: 'no_matching_stories' | 'already_sent' }
  | { kind: 'failed'; userId: string; reason: string }

interface SendResult {
  data?: { id?: string } | null
  error?: { message?: string; name?: string } | null
}

/** `idempotencyKey` is what stops the provider sending the same digest twice. */
type SendEmail = (message: BriefingMessage, idempotencyKey: string) => Promise<SendResult>

/** Waits before the second and third attempts. */
const RETRY_DELAYS_MS = [1_000, 3_000]

/** Provider errors that clear on their own. The rest fail the same way every time. */
const TRANSIENT_ERRORS = new Set([
  'rate_limit_exceeded',
  'application_error',
  'internal_server_error',
  'concurrent_idempotent_requests',
])

/**
 * The key was used today with different content. Vercel can run a cron twice,
 * and a second run writes a different personal draft, so this means the reader
 * already has today's email.
 */
const ALREADY_SENT = 'invalid_idempotent_request'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function attemptSend(send: () => Promise<SendResult>): Promise<SendResult> {
  try {
    return await send()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Email provider request failed.'
    return { error: { name: 'application_error', message } }
  }
}

/** Safe to repeat because every attempt carries the same idempotency key. */
async function sendWithRetry(
  send: () => Promise<SendResult>,
  sleep: (ms: number) => Promise<void>
): Promise<SendResult> {
  let result = await attemptSend(send)
  for (const delay of RETRY_DELAYS_MS) {
    if (!TRANSIENT_ERRORS.has(result.error?.name ?? '')) return result
    await sleep(delay)
    result = await attemptSend(send)
  }
  return result
}

function outcomeOf(userId: string, { data, error }: SendResult): DeliveryOutcome {
  if (error?.name === ALREADY_SENT) return { kind: 'skipped', userId, reason: 'already_sent' }
  if (error) {
    const reason = error.message || error.name || 'Email provider refused the request.'
    return { kind: 'failed', userId, reason }
  }
  if (!data?.id) {
    return { kind: 'failed', userId, reason: 'Email provider returned no delivery identifier.' }
  }
  return { kind: 'sent', userId, providerId: data.id }
}

/** Send one digest and report what happened without conflating skips with sends. */
export async function deliverBriefing(
  briefing: Briefing,
  recipient: BriefingRecipient,
  from: string,
  send: SendEmail,
  sleep: (ms: number) => Promise<void> = wait
): Promise<DeliveryOutcome> {
  const digest = buildDigestEmail(briefing, recipient)
  if (!digest) {
    return { kind: 'skipped', userId: recipient.userId, reason: 'no_matching_stories' }
  }

  const message: BriefingMessage = {
    from,
    to: recipient.email,
    subject: digest.subject,
    html: digest.html,
    headers: {
      'List-Unsubscribe': `<${recipient.unsubscribeHref ?? unsubscribeUrl(recipient.userId)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }
  const key = `briefing/${briefing.date}/${recipient.userId}`
  return outcomeOf(recipient.userId, await sendWithRetry(() => send(message, key), sleep))
}
