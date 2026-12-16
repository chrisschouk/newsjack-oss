import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExtractedArticle, StoryData } from '@/app/api/generate/helpers'
import { normalisePublicationDate } from '@/lib/engine/policy'

export interface OwnedStory extends StoryData {
  id: string
}

export class StoryIntakeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StoryIntakeError'
  }
}

function normaliseUrl(value: string): string {
  try {
    const url = new URL(value)
    url.hash = ''
    return url.toString()
  } catch {
    throw new StoryIntakeError('Story URL is invalid.')
  }
}

async function findOwnedStory(
  supabase: SupabaseClient,
  userId: string,
  column: 'id' | 'url',
  value: string
): Promise<OwnedStory | null> {
  const { data, error } = await supabase
    .from('stories')
    .select('id, title, summary, source_name, url')
    .eq(column, value)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new StoryIntakeError(`Could not read the Story: ${error.message}`)
  return (data as OwnedStory | null) ?? null
}

export async function getOwnedStory(
  supabase: SupabaseClient,
  userId: string,
  storyId: string
): Promise<OwnedStory> {
  const story = await findOwnedStory(supabase, userId, 'id', storyId)
  if (!story) throw new StoryIntakeError('Story not found.')
  return story
}

async function resolveCaptureFailure(
  supabase: SupabaseClient,
  userId: string,
  url: string,
  error: { code?: string; message?: string } | null
): Promise<OwnedStory> {
  if (error?.code !== '23505') {
    throw new StoryIntakeError(`Could not capture the Story: ${error?.message ?? 'unknown error'}`)
  }

  const winner = await findOwnedStory(supabase, userId, 'url', url)
  if (winner) return winner
  throw new StoryIntakeError('Could not capture the Story after a concurrent insert.')
}

/** Capture an external article as an owned Story, reusing the URL on retries. */
export async function captureExternalStory(
  supabase: SupabaseClient,
  userId: string,
  article: ExtractedArticle
): Promise<OwnedStory> {
  const url = normaliseUrl(article.url)
  const existing = await findOwnedStory(supabase, userId, 'url', url)
  if (existing) return existing

  const { data, error } = await supabase
    .from('stories')
    .insert({
      user_id: userId,
      title: article.title.trim(),
      summary: article.description.trim() || null,
      source_name: article.source.trim() || null,
      url,
      status: 'new',
      // A captured article's date is the page's own claim. Clamped like the RSS
      // scan clamps pubDate, so a future date cannot sit at the top of every feed.
      detected_at: normalisePublicationDate(article.date ?? ''),
      metadata: { intake: 'external' },
    })
    .select('id, title, summary, source_name, url')
    .single()

  if (!error && data) return data as OwnedStory
  // The unique index decides concurrent inserts; the loser returns the winner.
  return resolveCaptureFailure(supabase, userId, url, error)
}

export async function resolveOwnedStory(
  supabase: SupabaseClient,
  userId: string,
  input: { storyId?: string | null; article?: ExtractedArticle }
): Promise<OwnedStory> {
  if (input.storyId) return getOwnedStory(supabase, userId, input.storyId)
  if (input.article?.title && input.article.url) {
    return captureExternalStory(supabase, userId, input.article)
  }
  throw new StoryIntakeError('Missing Story ID or external article.')
}
