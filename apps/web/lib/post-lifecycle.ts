import type { SupabaseClient } from '@supabase/supabase-js'
import { getOwnedStory } from '@/lib/story-intake'
import {
  POST_STATUSES,
  UNCLAIMABLE_STATUSES,
  UNSCHEDULABLE_STATUSES,
  type PostStatus,
} from '@/lib/domain/post-lifecycle'
import type { Platform } from '@/lib/formats'

export type PostRow = Record<string, unknown> & {
  id: string
  user_id: string
  platform: string
  content: string
  status: PostStatus
  scheduled_for?: string | null
  title?: string | null
  published_url?: string | null
  story_id?: string | null
}

export class PostLifecycleError extends Error {
  constructor(
    message: string,
    readonly kind: 'invalid' | 'not-found' | 'conflict' | 'store' = 'store'
  ) {
    super(message)
    this.name = 'PostLifecycleError'
  }
}

export function scheduledTime(value: string | undefined, now = Date.now()): string {
  const date = value ? new Date(value) : new Date(now + 60 * 60 * 1000)
  if (Number.isNaN(date.getTime())) {
    throw new PostLifecycleError('scheduled_for must be a valid date and time.', 'invalid')
  }
  return date.toISOString()
}

function schedulableOnly<T extends { neq: (column: string, value: string) => T }>(query: T): T {
  return UNSCHEDULABLE_STATUSES.reduce((current, status) => current.neq('status', status), query)
}

export async function listPosts(
  supabase: SupabaseClient,
  userId: string,
  options: { status?: PostStatus | 'all'; limit?: number } = {}
): Promise<PostRow[]> {
  let query = supabase
    .from('generated_content')
    .select('*')
    .eq('user_id', userId)
    .order('scheduled_for', { ascending: true, nullsFirst: false })
    .limit(Math.min(100, Math.max(1, options.limit ?? 20)))

  if (options.status && options.status !== 'all') query = query.eq('status', options.status)
  const { data, error } = await query
  if (error) throw new PostLifecycleError(`Could not list Posts: ${error.message}`)
  return (data ?? []) as PostRow[]
}

export interface SchedulePostInput {
  postId?: string
  content?: string
  platform?: Platform
  scheduledFor?: string
  title?: string
  storyId?: string
  source: 'web' | 'agent'
}

async function scheduleExistingPost(
  supabase: SupabaseClient,
  userId: string,
  input: SchedulePostInput & { postId: string },
  when: string
): Promise<PostRow> {
  const { data, error } = await schedulableOnly(
    supabase
      .from('generated_content')
      .update({ status: 'scheduled', scheduled_for: when, title: input.title || undefined })
      .eq('id', input.postId)
      .eq('user_id', userId)
  )
    .select()
    .maybeSingle()

  if (error) throw new PostLifecycleError(`Could not schedule the Post: ${error.message}`)
  if (!data) {
    throw new PostLifecycleError(
      'That Post was not found, has been posted, or is publishing now.',
      'conflict'
    )
  }
  return data as PostRow
}

function requireNewPostInput(
  input: SchedulePostInput
): asserts input is SchedulePostInput & { content: string; platform: Platform } {
  if (!input.content?.trim() || !input.platform) {
    throw new PostLifecycleError('Provide postId or both content and platform.', 'invalid')
  }
}

async function insertScheduledPost(
  supabase: SupabaseClient,
  userId: string,
  input: SchedulePostInput & { content: string; platform: Platform },
  when: string
): Promise<PostRow> {
  if (input.storyId) await getOwnedStory(supabase, userId, input.storyId)

  const { data, error } = await supabase
    .from('generated_content')
    .insert({
      user_id: userId,
      story_id: input.storyId || null,
      platform: input.platform,
      content: input.content,
      title: input.title || null,
      status: 'scheduled',
      scheduled_for: when,
      source: input.source,
    })
    .select()
    .single()

  if (error || !data) {
    throw new PostLifecycleError(
      `Could not create the Post: ${error?.message ?? 'no row returned'}`
    )
  }
  return data as PostRow
}

export async function schedulePost(
  supabase: SupabaseClient,
  userId: string,
  input: SchedulePostInput
): Promise<PostRow> {
  const when = scheduledTime(input.scheduledFor)
  if (input.postId)
    return scheduleExistingPost(supabase, userId, { ...input, postId: input.postId }, when)
  requireNewPostInput(input)
  return insertScheduledPost(supabase, userId, input, when)
}

export async function cancelScheduledPost(
  supabase: SupabaseClient,
  userId: string,
  postId: string
): Promise<{ post: PostRow; changed: boolean }> {
  const { data, error } = await supabase
    .from('generated_content')
    .update({ status: 'draft', scheduled_for: null })
    .eq('id', postId)
    .eq('user_id', userId)
    .in('status', ['scheduled', 'ready'])
    .select()
    .maybeSingle()

  if (error) throw new PostLifecycleError(`Could not cancel the Post: ${error.message}`)
  if (data) return { post: data as PostRow, changed: true }

  const { data: existing, error: readError } = await supabase
    .from('generated_content')
    .select('*')
    .eq('id', postId)
    .eq('user_id', userId)
    .maybeSingle()

  if (readError) throw new PostLifecycleError(`Could not read the Post: ${readError.message}`)
  if (!existing) throw new PostLifecycleError('Post not found.', 'not-found')
  if (existing.status === 'draft') return { post: existing as PostRow, changed: false }
  throw new PostLifecycleError('Only a scheduled or waiting Post can be cancelled.', 'conflict')
}

/** Atomically release every due scheduled Post to the human approval queue. */
export async function releaseDuePosts(
  supabase: SupabaseClient,
  now = new Date()
): Promise<PostRow[]> {
  const { data, error } = await supabase
    .from('generated_content')
    .update({ status: 'ready' })
    .eq('status', 'scheduled')
    .lte('scheduled_for', now.toISOString())
    .select('id, user_id, platform, content, title, status')

  if (error) throw new PostLifecycleError(`Could not release due Posts: ${error.message}`)
  return (data ?? []) as PostRow[]
}

/** Claim is the publish lock: concurrent clicks can never both reach the provider. */
export async function claimPostForPublishing(
  supabase: SupabaseClient,
  userId: string,
  postId: string
): Promise<PostRow | null> {
  let claim = supabase
    .from('generated_content')
    .update({ status: 'publishing' })
    .eq('id', postId)
    .eq('user_id', userId)

  for (const status of UNCLAIMABLE_STATUSES) claim = claim.neq('status', status)

  const { data, error } = await claim
    .select('id, user_id, platform, content, status, published_url, story_id')
    .maybeSingle()

  if (error) throw new PostLifecycleError(`Could not claim the Post: ${error.message}`)
  return (data as PostRow) ?? null
}

/** Read an owned Post to explain why a publish claim did not match. */
export async function getPostForPublish(
  supabase: SupabaseClient,
  userId: string,
  postId: string
): Promise<PostRow | null> {
  const { data, error } = await supabase
    .from('generated_content')
    .select('id, user_id, platform, content, status, published_url, story_id')
    .eq('id', postId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new PostLifecycleError(`Could not read the Post: ${error.message}`)
  return (data as PostRow) ?? null
}

/** Release a provider claim after a failure so a person can fix the Post and retry. */
export async function releasePublishClaim(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  status: 'draft' | 'failed',
  errorMessage?: string
): Promise<void> {
  const { error } = await supabase
    .from('generated_content')
    .update({ status, error_message: errorMessage?.slice(0, 500) ?? null })
    .eq('id', postId)
    .eq('user_id', userId)
  if (error) throw new PostLifecycleError(`Could not release the Post: ${error.message}`)
}

/** Persist the provider acknowledgement after LinkedIn has accepted the Post. */
export async function acknowledgePublishedPost(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  url: string,
  publishedAt = new Date()
): Promise<void> {
  const { error } = await supabase
    .from('generated_content')
    .update({
      status: 'posted',
      is_published: true,
      published_at: publishedAt.toISOString(),
      published_url: url,
      error_message: null,
    })
    .eq('id', postId)
    .eq('user_id', userId)
    .eq('status', 'publishing')
  if (error) {
    throw new PostLifecycleError(
      `LinkedIn accepted the Post but it could not be recorded: ${error.message}`
    )
  }
}

export const LISTABLE_POST_STATUSES = [...POST_STATUSES, 'all'] as const
