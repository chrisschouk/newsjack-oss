/**
 * What state a post is in, and what may be done to it.
 *
 * This existed already, in four places that do not agree. `claimForPublish`
 * hard-codes two statuses it refuses; the scheduler cron knows one it moves;
 * the Post Library filters on the `is_published` boolean and so cannot see
 * `publishing`, `ready` or `failed` at all; and the authoritative version is a
 * sentence in a column comment:
 *
 *   draft → scheduled → ready → publishing → posted | failed
 *
 * A comment is a claim. This is the same statement as data, so the code that
 * depends on it reads it rather than restating it — and so `ready`, which the
 * scheduler exists to produce, stops being a state nothing in the app displays.
 */

/** Mirrors `generated_content_status_check`. Order is the lifecycle's own. */
export const POST_STATUSES = [
  'draft',
  'scheduled',
  'ready',
  'publishing',
  'posted',
  'failed',
] as const

export type PostStatus = (typeof POST_STATUSES)[number]

/** How a status reads on screen, and what it permits. */
export interface StatusSpec {
  /** Written from the reader's side, not the schema's. */
  label: string
  /** Drives the badge. Separate from the brand accent. */
  tone: 'neutral' | 'pending' | 'active' | 'done' | 'error'
  /** May a publish be claimed from here? */
  publishable: boolean
  /** Is the post finished, with nothing left to do? */
  terminal: boolean
  /** Is it waiting on a person right now? */
  awaitingApproval: boolean
  /**
   * May a send time be set or moved from here?
   *
   * Distinct from {@link publishable}: `publishing` is a claim already held and
   * a scheduled time written under it would race the platform call, so a post
   * that cannot be claimed cannot be scheduled either — but `posted` and
   * `publishing` are the only two, and they differ in why.
   */
  schedulable: boolean
}

export const POST_LIFECYCLE: Record<PostStatus, StatusSpec> = {
  draft: {
    label: 'Draft',
    tone: 'neutral',
    publishable: true,
    terminal: false,
    awaitingApproval: false,
    schedulable: true,
  },
  scheduled: {
    label: 'Scheduled',
    tone: 'pending',
    publishable: true,
    terminal: false,
    awaitingApproval: false,
    schedulable: true,
  },
  ready: {
    // The scheduler's whole job is producing this state, and nothing has ever
    // shown it. "Ready" alone reads as done; it means the opposite.
    label: 'Waiting for you',
    tone: 'active',
    publishable: true,
    terminal: false,
    awaitingApproval: true,
    schedulable: true,
  },
  publishing: {
    // A claim held while the platform call is in flight, not a resting state.
    label: 'Publishing',
    tone: 'active',
    publishable: false,
    terminal: false,
    awaitingApproval: false,
    schedulable: false,
  },
  posted: {
    label: 'Posted',
    tone: 'done',
    publishable: false,
    terminal: true,
    awaitingApproval: false,
    schedulable: false,
  },
  failed: {
    // Retryable on purpose: publish.ts releases the claim to 'failed' with the
    // platform's own message, so the reader can see it and try again.
    label: 'Failed',
    tone: 'error',
    publishable: true,
    terminal: false,
    awaitingApproval: false,
    schedulable: true,
  },
}

export function isPostStatus(value: unknown): value is PostStatus {
  return typeof value === 'string' && (POST_STATUSES as readonly string[]).includes(value)
}

/**
 * A row whose status is missing or unrecognised is a draft. Rows predate the
 * status column, so this is the common case on old content, not an error.
 */
export function toPostStatus(value: unknown): PostStatus {
  return isPostStatus(value) ? value : 'draft'
}

export function statusSpec(value: unknown): StatusSpec {
  return POST_LIFECYCLE[toPostStatus(value)]
}

/**
 * Whether a publish may be claimed from this status.
 *
 * `claimForPublish` refuses `publishing` and `posted` — one is a claim already
 * held, the other is done, and a double post cannot be undone from inside
 * NewsJack. It should ask this rather than naming those two itself.
 */
export function canClaimForPublish(value: unknown): boolean {
  return statusSpec(value).publishable
}

/** The statuses a claim must exclude, derived rather than listed. */
export const UNCLAIMABLE_STATUSES: readonly PostStatus[] = POST_STATUSES.filter(
  (s) => !POST_LIFECYCLE[s].publishable
)

/** Statuses that need a person. What "what is waiting for me" counts. */
export const AWAITING_APPROVAL_STATUSES: readonly PostStatus[] = POST_STATUSES.filter(
  (s) => POST_LIFECYCLE[s].awaitingApproval
)

export function isAwaitingApproval(value: unknown): boolean {
  return statusSpec(value).awaitingApproval
}

/**
 * Whether a send time may be set or moved on this post.
 *
 * The schedule API is owner-scoped but was written for the MCP, where the only
 * caller was an agent that had just listed drafts. A person clicking in the
 * library can reach any post, including one mid-publish, so the route asks this
 * before writing `scheduled_for`.
 */
export function canSchedule(value: unknown): boolean {
  return statusSpec(value).schedulable
}

/**
 * The statuses a schedule write must exclude, derived rather than listed.
 *
 * Safe as a `.neq()` chain because `generated_content.status` is not null and
 * defaults to 'draft'. On a nullable column the chain would silently drop every
 * null row, since `null != 'posted'` is null rather than true.
 */
export const UNSCHEDULABLE_STATUSES: readonly PostStatus[] = POST_STATUSES.filter(
  (s) => !POST_LIFECYCLE[s].schedulable
)

/** Statuses where `scheduled_for` is a live promise rather than leftover data. */
export const PENDING_SEND_STATUSES: readonly PostStatus[] = ['scheduled', 'ready']

export function hasPendingSend(value: unknown): boolean {
  return (PENDING_SEND_STATUSES as readonly string[]).includes(toPostStatus(value))
}
