/**
 * The scan pays for a score once.
 *
 * Until 13 Dec 2026 the dedupe only skipped articles it had stored, so an
 * article that scored below the threshold was scored again on every
 * five-minute pass: about 70,500 model calls a day for four users. These run
 * the scan twice against the same feed and count the scoring calls, so they
 * hold whatever the plumbing looks like.
 *
 * The second half covers custom feeds and switched-off feeds, which the
 * settings page saved and the scan ignored until the same day.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

type Scored = { score: number; source: string; rawText: null }
const scoreStoryDetailed = vi.fn(
  async (..._args: unknown[]): Promise<Scored> => ({ score: 0.1, source: 'ai', rawText: null })
)

vi.mock('@/lib/engine/score', () => ({
  scoreStoryDetailed: (...args: unknown[]) => scoreStoryDetailed(...args),
  MIN_RELEVANCE_TO_STORE: 0.4,
}))

vi.mock('@/lib/engine/sources', () => ({
  SOURCES: { music: [{ name: 'Test Feed', url: 'https://example.test/feed' }] },
}))

type Row = Record<string, unknown>

const db: Record<string, Row[]> = {}
let rejectionReadFails = false

function resetDb() {
  db.user_industries = [{ industry_slug: 'music', user_id: 'user-1', focus: null }]
  db.user_keywords = []
  db.user_sources = []
  db.disabled_global_sources = []
  db.stories = []
  db.scan_rejections = []
  rejectionReadFails = false
}

/** Enough of Supabase for runScan: filters are ignored, tables hold state. */
function fakeSupabase() {
  const query = (table: string) => {
    const result = () =>
      table === 'scan_rejections' && rejectionReadFails
        ? { data: null, error: { message: 'relation does not exist' } }
        : { data: db[table] ?? [], error: null }
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      gte: () => chain,
      then: (resolve: (v: unknown) => void) => Promise.resolve(result()).then(resolve),
      insert(input: Row | Row[]) {
        db[table].push(...(Array.isArray(input) ? input : [input]))
        return Promise.resolve({ error: null })
      },
      upsert(input: Row[]) {
        db[table].push(...input)
        return Promise.resolve({ error: null })
      },
    }
    return chain
  }
  return { from: query }
}

vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase() }))

function article(link: string) {
  return {
    title: 'A label changes its distribution deal',
    summary: 'Terms were not disclosed.',
    link,
    pubDate: new Date().toISOString(),
  }
}

const fetchedUrls: string[] = []
const parser = {
  parse: async (url: string) => {
    fetchedUrls.push(url)
    return [article(`${url}#story`)]
  },
}

async function scan() {
  const { runScan } = await import('./scan')
  return runScan({ parser })
}

beforeEach(() => {
  resetDb()
  fetchedUrls.length = 0
  scoreStoryDetailed.mockReset()
  scoreStoryDetailed.mockImplementation(async () => ({ score: 0.1, source: 'ai', rawText: null }))
  vi.resetModules()
})

describe('rejected articles are scored once', () => {
  it('does not score a turned-down article again on the next pass', async () => {
    const first = await scan()
    const second = await scan()

    expect(scoreStoryDetailed).toHaveBeenCalledTimes(1)
    expect(first).toMatchObject({ scored: 1, rejectionsReused: 0, stories: 0 })
    expect(second).toMatchObject({ scored: 0, rejectionsReused: 1, stories: 0 })
  })

  it('keeps no record of the article text or the user, only the link and a hash', async () => {
    db.user_industries = [
      { industry_slug: 'music', user_id: 'user-1', focus: 'UK grassroots venues' },
    ]

    await scan()

    expect(db.scan_rejections).toHaveLength(1)
    const row = db.scan_rejections[0]
    expect(row).toMatchObject({ url: 'https://example.test/feed#story', industry_slug: 'music' })
    expect(Object.keys(row).sort()).toEqual([
      'focus_key',
      'industry_slug',
      'relevance',
      'scored_at',
      'url',
    ])
    expect(String(row.focus_key)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('does not remember a keyword guess made after the model call failed', async () => {
    scoreStoryDetailed.mockImplementation(async () => ({
      score: 0.1,
      source: 'keyword_call_failed',
      rawText: null,
    }))

    await scan()
    await scan()

    expect(db.scan_rejections).toHaveLength(0)
    expect(scoreStoryDetailed).toHaveBeenCalledTimes(2)
  })

  it('still scores for someone whose focus differs from the one that rejected it', async () => {
    await scan()
    db.user_industries.push({ industry_slug: 'music', user_id: 'user-2', focus: 'Royalties' })

    await scan()

    expect(scoreStoryDetailed).toHaveBeenCalledTimes(2)
    expect(scoreStoryDetailed.mock.calls[1][3]).toBe('Royalties')
  })

  it('scores as before when the rejection table cannot be read', async () => {
    rejectionReadFails = true

    await scan()
    await scan()

    expect(scoreStoryDetailed).toHaveBeenCalledTimes(2)
  })

  it('stores an article that passes, exactly as before', async () => {
    scoreStoryDetailed.mockImplementation(async () => ({ score: 0.8, source: 'ai', rawText: null }))

    const result = await scan()

    expect(result.stories).toBe(1)
    expect(db.scan_rejections).toHaveLength(0)
    expect(db.stories[0]).toMatchObject({ user_id: 'user-1', relevance_score: 0.8 })
  })
})

describe('a reader keyword boost', () => {
  it('lifts the score for that reader and keeps the unboosted score beside it', async () => {
    scoreStoryDetailed.mockImplementation(async () => ({ score: 0.8, source: 'ai', rawText: null }))
    db.user_industries.push({ industry_slug: 'music', user_id: 'user-2', focus: null })
    db.user_keywords = [{ user_id: 'user-1', keyword: 'Distribution' }]

    await scan()

    const rowFor = (userId: string) => db.stories.find((row) => row.user_id === userId)
    expect(rowFor('user-1')?.relevance_score).toBeCloseTo(0.95)
    expect(rowFor('user-1')?.metadata).toEqual({ industry: 'music', base_relevance: 0.8 })
    expect(rowFor('user-2')).toMatchObject({ relevance_score: 0.8 })
    expect(rowFor('user-2')?.metadata).toEqual({ industry: 'music' })
  })
})

describe('a reader focus', () => {
  it('marks the score as focused without copying the focus text', async () => {
    scoreStoryDetailed.mockImplementation(async () => ({ score: 0.8, source: 'ai', rawText: null }))
    db.user_industries = [{ industry_slug: 'music', user_id: 'user-1', focus: 'UK venues' }]

    await scan()

    expect(db.stories[0].metadata).toEqual({ industry: 'music', focused: true })
  })
})

describe('custom and switched-off feeds', () => {
  beforeEach(() => {
    scoreStoryDetailed.mockImplementation(async () => ({ score: 0.8, source: 'ai', rawText: null }))
  })

  it('scans a custom feed and stores its stories for its owner only', async () => {
    db.user_industries.push({ industry_slug: 'music', user_id: 'user-2', focus: null })
    db.user_sources = [
      { user_id: 'user-2', name: 'My blog', url: 'https://mine.test/rss', industry_slug: 'music' },
    ]

    await scan()

    expect(fetchedUrls).toContain('https://mine.test/rss')
    const fromCustom = db.stories.filter((row) => row.url === 'https://mine.test/rss#story')
    expect(fromCustom).toHaveLength(1)
    expect(fromCustom[0]).toMatchObject({ user_id: 'user-2', source_name: 'My blog' })
  })

  it('does not fetch a built-in feed its only subscriber switched off', async () => {
    db.disabled_global_sources = [{ user_id: 'user-1', source_name: 'Test Feed' }]

    const result = await scan()

    expect(fetchedUrls).not.toContain('https://example.test/feed')
    expect(result.stories).toBe(0)
  })
})

describe('focus grouping', () => {
  it('passes each focus into the score', async () => {
    db.user_industries = [{ industry_slug: 'music', user_id: 'user-1', focus: 'Royalties' }]

    await scan()

    expect(scoreStoryDetailed).toHaveBeenCalledTimes(1)
    expect(scoreStoryDetailed.mock.calls[0][2]).toBe('music')
    expect(scoreStoryDetailed.mock.calls[0][3]).toBe('Royalties')
  })

  it('scores once for everyone who shares a focus, and once per different focus', async () => {
    scoreStoryDetailed.mockImplementation(async () => ({ score: 0.8, source: 'ai', rawText: null }))
    db.user_industries = [
      { industry_slug: 'music', user_id: 'user-1', focus: null },
      { industry_slug: 'music', user_id: 'user-2', focus: '' },
      { industry_slug: 'music', user_id: 'user-3', focus: 'Royalties' },
    ]

    const result = await scan()

    expect(scoreStoryDetailed).toHaveBeenCalledTimes(2)
    expect(result.stories).toBe(3)
  })

  it('stores nothing below the floor', async () => {
    const result = await scan()

    expect(result.stories).toBe(0)
    expect(db.stories).toHaveLength(0)
  })
})
