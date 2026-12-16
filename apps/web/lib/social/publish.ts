/**
 * Publishing one approved draft.
 *
 * The route is thin; the decisions live here so they can be tested against a
 * stub Supabase and a stub publisher rather than against LinkedIn.
 *
 * The thing this module exists to get right is publishing a draft exactly once.
 * Everything else here (a wrong platform, a missing connection, a rejected
 * post) leaves the user where they started and they can try again. A double
 * post cannot be undone from inside NewsJack, so the claim below happens before
 * the network call, not after it.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { LinkedInError, personUrn, publishPost, type PublishResult } from './linkedin'
import { getAccountForPublish, markAccountInvalid, type AccountWithToken } from './accounts'
import {
  acknowledgePublishedPost,
  claimPostForPublishing,
  getPostForPublish,
  releasePublishClaim,
  type PostRow,
} from '@/lib/post-lifecycle'

/** Why a publish did not happen, in terms the UI can act on. */
export type PublishFailure =
  | 'not-found'
  | 'wrong-platform'
  | 'already-posted'
  | 'in-flight'
  | 'not-connected'
  | 'needs-reconnect'
  | 'platform-error'
  | 'recording-error'

export interface PublishOutcome {
  ok: boolean
  failure?: PublishFailure
  message?: string
  url?: string
  /** True when waiting and trying the same draft again could work. */
  retryable?: boolean
}

export type ContentRow = PostRow

/** The publishing call, injectable so tests never reach the network. */
export type Publisher = (params: {
  accessToken: string
  authorUrn: string
  text: string
  articleTitle?: string | null
}) => Promise<PublishResult>

/**
 * The headline of the story a draft was written from, or null.
 *
 * LinkedIn will not accept an article card that carries only a URL, so this is
 * what decides whether the post goes out with a card or as plain text. A
 * missing story is normal (a draft can be written from nothing) and must not
 * stop the publish, so every failure here returns null rather than throwing.
 */
async function storyTitle(
  supabase: SupabaseClient,
  storyId: string | null
): Promise<string | null> {
  if (!storyId) return null
  const { data, error } = await supabase
    .from('stories')
    .select('title')
    .eq('id', storyId)
    .maybeSingle()
  if (error) {
    console.error('[publish] could not read the story title:', error)
    return null
  }
  return (data?.title as string | undefined) ?? null
}

/**
 * Writes what the provider actually said, which the user-facing message
 * deliberately does not carry.
 *
 * Without this, one 422 looks like every other 422. Production spent 1
 * September 2026 reporting that LinkedIn had refused a post with no way to
 * find out why, because the branch that built the friendly message dropped the
 * response body on the floor.
 */
function logRefusal(contentId: string, error: LinkedInError | null, fallback: string): void {
  const status = error?.status ?? 'none'
  console.error(
    `[publish] LinkedIn refused content ${contentId} (status ${status}):`,
    error?.providerDetail ?? fallback
  )
}

async function recordAttempt(
  supabase: SupabaseClient,
  params: {
    userId: string
    contentId: string
    succeeded: boolean
    publishedUrl?: string | null
    errorMessage?: string | null
  }
): Promise<void> {
  // The audit row is a nicety; failing to write it must never turn a successful
  // publish into a reported failure.
  try {
    const { error } = await supabase.from('social_publish_attempts').insert({
      user_id: params.userId,
      content_id: params.contentId,
      provider: 'linkedin',
      succeeded: params.succeeded,
      published_url: params.publishedUrl ?? null,
      error_message: params.errorMessage?.slice(0, 500) ?? null,
    })
    if (error) console.error('[publish] could not record attempt:', error)
  } catch (err) {
    console.error('[publish] could not record attempt:', err)
  }
}

interface PublishContext {
  supabase: SupabaseClient
  userId: string
  contentId: string
}

type PhaseResult<T> = { value: T; outcome?: never } | { value?: never; outcome: PublishOutcome }

async function explainUnclaimed(context: PublishContext): Promise<PublishOutcome> {
  const existing = await getPostForPublish(context.supabase, context.userId, context.contentId)
  if (!existing) {
    return { ok: false, failure: 'not-found', message: 'That post could not be found.' }
  }
  if (existing.status === 'posted') {
    return {
      ok: false,
      failure: 'already-posted',
      message: 'This post has already gone out.',
      url: existing.published_url ?? undefined,
    }
  }
  return {
    ok: false,
    failure: 'in-flight',
    message: 'This post is already being published. Give it a moment.',
  }
}

async function claimPost(context: PublishContext): Promise<PhaseResult<PostRow>> {
  const row = await claimPostForPublishing(context.supabase, context.userId, context.contentId)
  return row ? { value: row } : { outcome: await explainUnclaimed(context) }
}

async function releaseClaim(
  context: PublishContext,
  status: 'draft' | 'failed',
  message?: string
): Promise<void> {
  await releasePublishClaim(context.supabase, context.userId, context.contentId, status, message)
}

async function requireLinkedInPost(
  context: PublishContext,
  post: PostRow
): Promise<PublishOutcome | null> {
  if (post.platform === 'linkedin') return null
  await releaseClaim(context, 'draft')
  return {
    ok: false,
    failure: 'wrong-platform',
    message: `Only LinkedIn posts can be published from NewsJack for now. This one is a ${post.platform} post, so copy it across by hand.`,
  }
}

async function loadPublishingAccount(
  context: PublishContext,
  load: (userId: string) => Promise<AccountWithToken | null>
): Promise<PhaseResult<AccountWithToken>> {
  try {
    const account = await load(context.userId)
    if (account) return { value: account }
    await releaseClaim(context, 'draft')
    return {
      outcome: {
        ok: false,
        failure: 'not-connected',
        message: 'No LinkedIn account is connected. Connect one in Settings, then publish.',
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connection unavailable'
    await releaseClaim(context, 'draft', message)
    return {
      outcome: {
        ok: false,
        failure:
          error instanceof LinkedInError && error.needsReconnect
            ? 'needs-reconnect'
            : 'platform-error',
        message,
      },
    }
  }
}

async function noteInvalidAccount(
  supabase: SupabaseClient,
  account: AccountWithToken,
  error: LinkedInError | null,
  message: string
): Promise<void> {
  if (!error?.needsReconnect) return
  try {
    await markAccountInvalid(account.id, message, supabase)
  } catch (writeError) {
    console.error('[publish] could not mark the LinkedIn account invalid:', writeError)
  }
}

async function sendPost(
  context: PublishContext,
  post: PostRow,
  account: AccountWithToken,
  publisher: Publisher
): Promise<PhaseResult<PublishResult>> {
  try {
    const result = await publisher({
      accessToken: account.accessToken,
      authorUrn: personUrn(account.providerAccountId),
      text: post.content,
      articleTitle: await storyTitle(context.supabase, post.story_id ?? null),
    })
    return { value: result }
  } catch (error) {
    const linkedInError = error instanceof LinkedInError ? error : null
    const message = error instanceof Error ? error.message : 'The post could not be published.'
    logRefusal(context.contentId, linkedInError, message)
    await noteInvalidAccount(context.supabase, account, linkedInError, message)
    await releaseClaim(context, 'failed', message)
    await recordAttempt(context.supabase, {
      userId: context.userId,
      contentId: context.contentId,
      succeeded: false,
      errorMessage: message,
    })
    return {
      outcome: {
        ok: false,
        failure: linkedInError?.needsReconnect ? 'needs-reconnect' : 'platform-error',
        message,
        retryable: linkedInError?.retryable ?? false,
      },
    }
  }
}

async function recordPublished(
  context: PublishContext,
  result: PublishResult
): Promise<PublishOutcome> {
  try {
    await acknowledgePublishedPost(context.supabase, context.userId, context.contentId, result.url)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'The provider receipt could not be saved.'
    console.error('[publish] LinkedIn accepted the Post but acknowledgement failed:', message)
    await recordAttempt(context.supabase, {
      userId: context.userId,
      contentId: context.contentId,
      succeeded: true,
      publishedUrl: result.url,
      errorMessage: message,
    })
    return {
      ok: false,
      failure: 'recording-error',
      message:
        'LinkedIn accepted this Post, but NewsJack could not record it. Do not publish it again. Refresh before taking another action.',
      url: result.url,
      retryable: false,
    }
  }

  await recordAttempt(context.supabase, {
    userId: context.userId,
    contentId: context.contentId,
    succeeded: true,
    publishedUrl: result.url,
  })
  return { ok: true, url: result.url }
}

/**
 * Publishes one draft to the user's connected LinkedIn account.
 *
 * Only ever called for a draft a human has just pressed Post on. Nothing in
 * this codebase calls it from a cron: the scheduler marks a post due and stops,
 * and the approval is the click.
 */
export async function publishContent(params: {
  supabase: SupabaseClient
  userId: string
  contentId: string
  /** Injected in tests. Defaults to the real LinkedIn call. */
  publisher?: Publisher
  /** Injected in tests. Defaults to the real account lookup. */
  loadAccount?: (userId: string) => Promise<AccountWithToken | null>
}): Promise<PublishOutcome> {
  const { supabase, userId, contentId } = params
  const publisher = params.publisher ?? publishPost
  const loadAccount =
    params.loadAccount ??
    ((uid: string) => getAccountForPublish({ userId: uid, provider: 'linkedin', supabase }))

  const context = { supabase, userId, contentId }
  const claimed = await claimPost(context)
  if (claimed.outcome) return claimed.outcome
  const platformFailure = await requireLinkedInPost(context, claimed.value)
  if (platformFailure) return platformFailure
  const account = await loadPublishingAccount(context, loadAccount)
  if (account.outcome) return account.outcome
  const sent = await sendPost(context, claimed.value, account.value, publisher)
  if (sent.outcome) return sent.outcome
  return recordPublished(context, sent.value)
}
