/**
 * Integration guard for the Jev shadow wiring in the scan loop.
 *
 * The contract Chris approved (29 Sep 2026): every story still gets its
 * stored relevance from the existing scorer, and Jev's score is recorded
 * alongside for comparison only. This asserts the actual stored row rather
 * than reading the source, so it survives a rewrite of the plumbing as long
 * as the contract holds, and fails any change that lets Jev influence
 * `relevance_score`, the storage decision, or scan success.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const scoreStory = vi.fn(async () => 0.9)
const jevRelevance = vi.fn()
const inserted: Record<string, unknown>[][] = []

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

vi.mock('@/lib/engine/jev-relevance', async () => {
  const actual = await vi.importActual<typeof import('@/lib/engine/jev-relevance')>(
    '@/lib/engine/jev-relevance'
  )
  return {
    ...actual,
    jevRelevance: (...args: unknown[]) => jevRelevance(...(args as [])),
  }
})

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
          ...thenable([]),
          insert(input: Record<string, unknown> | Record<string, unknown>[]) {
            inserted.push(Array.isArray(input) ? input : [input])
            return Promise.resolve({ error: null })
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

describe('scan + Jev shadow wiring', () => {
  const originalEnabled = process.env.NEWSJACK_JEV_SHADOW_ENABLED
  const originalTimeout = process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS

  beforeEach(() => {
    scoreStory.mockClear()
    jevRelevance.mockClear()
    inserted.length = 0
    vi.resetModules()
  })

  afterEach(() => {
    if (originalEnabled === undefined) delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
    else process.env.NEWSJACK_JEV_SHADOW_ENABLED = originalEnabled
    if (originalTimeout === undefined) delete process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS
    else process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS = originalTimeout
  })

  it('never calls Jev, and stores no jev_* columns, with the flag off', async () => {
    delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
    jevRelevance.mockResolvedValue({
      score: 0.6,
      rung: 2,
      ambiguous: false,
      ambiguityProbability: 0,
      model: 'jev-1.13.0',
      costUsd: 0,
      generationId: null,
      inputTokens: 0,
      outputTokens: 0,
    })

    const result = await scan()

    expect(jevRelevance).not.toHaveBeenCalled()
    expect(result.stories).toBe(1)
    expect(inserted[0][0]).toMatchObject({ relevance_score: 0.9 })
    expect(inserted[0][0]).not.toHaveProperty('jev_relevance')
  })

  it('records the Jev score alongside the stored relevance without changing it', async () => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'true'
    jevRelevance.mockResolvedValue({
      score: 0.62,
      rung: 2,
      ambiguous: true,
      ambiguityProbability: 0.7,
      model: 'jev-1.13.0',
      costUsd: 0.00002,
      generationId: 'req-1',
      inputTokens: 400,
      outputTokens: 0,
    })

    const result = await scan()

    expect(jevRelevance).toHaveBeenCalledTimes(1)
    expect(result.stories).toBe(1)
    expect(inserted[0][0]).toMatchObject({
      relevance_score: 0.9,
      jev_relevance: 0.62,
      jev_ambiguous: true,
      jev_model: 'jev-1.13.0',
      jev_cost_usd: 0.00002,
    })
  })

  it('stores exactly the same row when Jev fails, with no jev_* columns', async () => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'true'
    jevRelevance.mockRejectedValue(new Error('typesafe down'))

    const withFailure = await scan()
    const rowWithFailure = inserted[0][0]

    inserted.length = 0
    delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
    const withoutShadow = await scan()
    const rowWithoutShadow = inserted[0][0]

    expect(withFailure.stories).toBe(1)
    expect(withoutShadow.stories).toBe(1)
    expect(rowWithFailure).not.toHaveProperty('jev_relevance')
    expect(rowWithFailure).toEqual(rowWithoutShadow)
  })

  it('stores the same row and does not hang when Jev is slower than the shadow timeout', async () => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'true'
    process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS = '10'
    jevRelevance.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                score: 0.9,
                rung: 4,
                ambiguous: false,
                ambiguityProbability: 0,
                model: 'jev-1.13.0',
                costUsd: 0,
                generationId: null,
                inputTokens: 0,
                outputTokens: 0,
              }),
            500
          )
        )
    )

    const started = Date.now()
    const result = await scan()
    const elapsedMs = Date.now() - started

    expect(result.stories).toBe(1)
    expect(inserted[0][0]).toMatchObject({ relevance_score: 0.9 })
    expect(inserted[0][0]).not.toHaveProperty('jev_relevance')
    // Well under the 500ms the stub takes to resolve, proving the scan moved
    // on rather than waiting on the slow call.
    expect(elapsedMs).toBeLessThan(400)
  })
})
