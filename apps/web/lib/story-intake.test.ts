import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { captureExternalStory, getOwnedStory, StoryIntakeError } from './story-intake'

type Result = { data: unknown; error: { message: string; code?: string } | null }

function store(results: Result[]): SupabaseClient {
  const next = () => Promise.resolve(results.shift() ?? { data: null, error: null })
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    single: vi.fn(next),
    maybeSingle: vi.fn(next),
  }
  return { from: vi.fn(() => chain) } as unknown as SupabaseClient
}

const article = {
  title: 'Royalty terms change',
  description: 'The change applies today.',
  source: 'Example Music',
  url: 'https://example.com/story#section',
}

describe('Story Intake', () => {
  it('never returns another user’s Story', async () => {
    const supabase = store([{ data: null, error: null }])
    await expect(getOwnedStory(supabase, 'user-1', 'story-2')).rejects.toThrow(StoryIntakeError)
  })

  it('reuses an owned Story with the same normalised URL', async () => {
    const existing = {
      id: 'story-1',
      title: article.title,
      summary: article.description,
      source_name: article.source,
      url: 'https://example.com/story',
    }
    const supabase = store([{ data: existing, error: null }])

    await expect(captureExternalStory(supabase, 'user-1', article)).resolves.toEqual(existing)
  })

  it('creates an owned Story before generation uses an external article', async () => {
    const captured = {
      id: 'story-new',
      title: article.title,
      summary: article.description,
      source_name: article.source,
      url: 'https://example.com/story',
    }
    const supabase = store([
      { data: null, error: null },
      { data: captured, error: null },
    ])

    await expect(captureExternalStory(supabase, 'user-1', article)).resolves.toEqual(captured)
  })
})

describe('Story Intake dates', () => {
  it('stamps a captured article dated in the future at capture time', async () => {
    const before = Date.now()
    const supabase = store([
      { data: null, error: null },
      { data: { id: 'story-new' }, error: null },
    ])

    await captureExternalStory(supabase, 'user-1', { ...article, date: '2030-01-01T00:00:00Z' })

    const chain = (supabase.from as ReturnType<typeof vi.fn>).mock.results[0].value
    const inserted = chain.insert.mock.calls[0][0] as { detected_at: string }
    const detectedAt = new Date(inserted.detected_at).getTime()
    expect(detectedAt).toBeGreaterThanOrEqual(before)
    expect(detectedAt).toBeLessThanOrEqual(Date.now())
  })
})
