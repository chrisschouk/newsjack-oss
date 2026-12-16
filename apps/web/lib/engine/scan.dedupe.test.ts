/**
 * The dedupe invariant, asserted by running the scan rather than reading it.
 *
 * The rule this protects is a cost rule: the scan runs every five minutes, so
 * on any given pass nearly every article in a feed is one we already stored.
 * Scoring before checking meant paying for an LLM call on every article on
 * every pass and throwing the answer away.
 *
 * It used to be guarded by two tests that searched scan.ts for the literal
 * string `.select('user_id')` and asserted it appeared before `scoreStory(`.
 * On 1 Sep 2026 the dedupe was improved from one query per article to one query
 * per source, which is a straight win on the only route that has ever timed
 * out, and both guards failed. The invariant they existed to protect had not
 * moved at all. Only the string had.
 *
 * A guard that fails when the code improves teaches the next agent to revert
 * the improvement, so these assert behaviour instead: given a feed whose
 * articles are already stored for every subscriber, scoreStory is never called.
 * That survives any rewrite that keeps the rule, and fails any that drops it.
 *
 * See docs/system/DESIGN.md, "Guard discipline".
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const scoreStory = vi.fn(async () => 0.9)
const inserted: Record<string, unknown>[][] = []
const insertErrors: Array<{ code: string; message: string } | null> = []

/** Rows pretending to be already in `stories`, keyed by url. */
let storedUrls: { url: string; user_id: string }[] = []

vi.mock('@/lib/engine/score', () => ({
  scoreStoryDetailed: async (...args: unknown[]) => ({
    score: await scoreStory(...(args as [])),
    source: 'ai',
    rawText: null,
  }),
  MIN_RELEVANCE_TO_STORE: 0.3,
}))

vi.mock('@/lib/engine/sources', () => ({
  SOURCES: { music: [{ name: 'Test Feed', url: 'https://example.test/feed' }] },
}))

/**
 * The narrowest Supabase stand-in that answers what runScan asks: who is
 * subscribed, which keywords they have, which urls are already stored, and an
 * insert that records what it was given.
 */
function fakeSupabase() {
  const thenable = (rows: unknown[]) => ({
    select: () => thenable(rows),
    eq: () => thenable(rows),
    in: () => thenable(rows),
    gte: () => thenable(rows),
    upsert: () => Promise.resolve({ error: null }),
    then: (resolve: (v: { data: unknown[]; error: null }) => void) =>
      Promise.resolve({ data: rows, error: null }).then(resolve),
  })

  return {
    from(table: string) {
      if (table === 'user_industries') {
        return thenable([{ industry_slug: 'music', user_id: 'user-1', focus: null }])
      }
      if (table === 'user_keywords') return thenable([])
      if (table === 'stories') {
        return {
          ...thenable(storedUrls),
          insert(input: Record<string, unknown> | Record<string, unknown>[]) {
            const error = insertErrors.shift() ?? null
            if (!error) inserted.push(Array.isArray(input) ? input : [input])
            return Promise.resolve({ error })
          },
        }
      }
      return thenable([])
    },
  }
}

vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase() }))

const ARTICLE = {
  title: 'Spotify opens its playlist tools',
  summary: 'Release metadata now feeds the playlisting model directly.',
  link: 'https://example.test/spotify-playlist-tools',
  pubDate: new Date().toISOString(),
}

const parser = { parse: async () => [ARTICLE] }

async function scan() {
  const { runScan } = await import('./scan')
  return runScan({ parser })
}

describe('the scan checks before it spends', () => {
  beforeEach(() => {
    scoreStory.mockClear()
    inserted.length = 0
    insertErrors.length = 0
    storedUrls = []
    vi.resetModules()
  })

  it('never scores an article every subscriber already has', async () => {
    storedUrls = [{ url: ARTICLE.link, user_id: 'user-1' }]

    const result = await scan()

    expect(scoreStory).not.toHaveBeenCalled()
    expect(inserted).toHaveLength(0)
    expect(result.stories).toBe(0)
  })

  it('scores and stores an article nobody has yet', async () => {
    storedUrls = []

    const result = await scan()

    expect(scoreStory).toHaveBeenCalledTimes(1)
    expect(result.stories).toBe(1)
    expect(inserted[0][0]).toMatchObject({ user_id: 'user-1', url: ARTICLE.link })
  })

  it('stores one row for a link the feed lists twice', async () => {
    // Batching the dedupe into one query per source made it a snapshot taken
    // before the loop, so a repeated link would otherwise pass the check twice.
    const { runScan } = await import('./scan')
    const result = await runScan({ parser: { parse: async () => [ARTICLE, { ...ARTICLE }] } })

    expect(scoreStory).toHaveBeenCalledTimes(1)
    expect(result.stories).toBe(1)
  })

  it('treats a concurrent unique-key winner as an already stored Story', async () => {
    insertErrors.push(
      { code: '23505', message: 'duplicate key' },
      { code: '23505', message: 'duplicate key' }
    )

    const result = await scan()

    expect(scoreStory).toHaveBeenCalledTimes(1)
    expect(result.stories).toBe(0)
    expect(inserted).toHaveLength(0)
  })
})

describe('the scan stops before the cron is killed', () => {
  beforeEach(() => {
    scoreStory.mockClear()
    inserted.length = 0
    insertErrors.length = 0
    storedUrls = []
    vi.resetModules()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stops scoring once the budget is spent and says so', async () => {
    let now = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    scoreStory.mockImplementation(async () => {
      now += 100
      return 0.9
    })
    const articles = [1, 2, 3, 4].map((n) => ({ ...ARTICLE, link: `${ARTICLE.link}-${n}` }))

    const { runScan } = await import('./scan')
    const result = await runScan({ parser: { parse: async () => articles }, budgetMs: 150 })

    expect(scoreStory).toHaveBeenCalledTimes(2)
    expect(result.stories).toBe(2)
    expect(result.message).toMatch(/time budget/)
  })
})
