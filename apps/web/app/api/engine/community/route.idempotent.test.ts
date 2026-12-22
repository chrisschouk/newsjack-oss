/**
 * The community cron must land what it can and say what it could not.
 *
 * On 6 Sep 2026 the production log held four scheduled runs of this route
 * and three had returned 500 with the same message: a planned insert collided
 * with `stories_user_url_unique`, because the owner already held the URL
 * outside the planner's 500-row match window. One failing URL in the first
 * industry aborted the whole run, so no industry after it was fetched either.
 * Nothing in the unit suite could see it, because the route was only tested
 * for auth.
 *
 * These run the route against a Supabase stand-in and assert the behaviour
 * that was missing: held URLs are skipped, a duplicate within one run lands
 * once, a URL race drops only the loser, one industry's fault does not stop
 * the next, and a thread dated in the future is stamped at ingestion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CommunityItem } from '@/lib/engine/community/category-source'

type Row = Record<string, unknown>
type InsertError = { code: string; message: string } | null

const state = {
  industries: [{ industry_slug: 'music', user_id: 'user-1' }] as Row[],
  itemsByIndustry: {} as Record<string, CommunityItem[] | Error>,
  existingStories: [] as Row[],
  heldUrls: [] as string[],
  insertErrors: [] as InsertError[],
  inserted: [] as Row[][],
  updated: [] as Row[],
}

/**
 * The narrowest stand-in that answers what the route asks. Filters are
 * recorded rather than applied, and the one query that must be told apart,
 * the held-URL check, is recognised by its `.in('url', ...)` call.
 */
function fakeQuery(table: string) {
  const calls: string[] = []
  const query: Record<string, unknown> = {}
  const chain = () => query
  for (const method of ['select', 'eq', 'order', 'limit']) {
    query[method] = (...args: unknown[]) => {
      calls.push(`${method}:${String(args[0])}`)
      return chain()
    }
  }
  query.in = (column: string) => {
    calls.push(`in:${column}`)
    return chain()
  }
  query.update = (input: Row) => {
    state.updated.push(input)
    return chain()
  }
  query.insert = (input: Row | Row[]) => {
    const error = state.insertErrors.shift() ?? null
    if (!error) state.inserted.push(Array.isArray(input) ? input : [input])
    return Promise.resolve({ error })
  }
  query.then = (resolve: (value: { data: unknown; error: null }) => void) => {
    let data: unknown = []
    if (table === 'user_industries') data = state.industries
    else if (table === 'stories' && calls.includes('in:url')) {
      data = state.heldUrls.map((url) => ({ url }))
    } else if (table === 'stories') data = state.existingStories
    return Promise.resolve({ data, error: null }).then(resolve)
  }
  return query
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (table: string) => fakeQuery(table) }),
}))

vi.mock('@/lib/engine/community', () => ({
  fetchCommunityItems: async (industry: string) => {
    const items = state.itemsByIndustry[industry] ?? []
    if (items instanceof Error) throw items
    return items
  },
}))

vi.mock('@/lib/engine/community-cache', () => ({
  writeCommunityCache: async () => undefined,
}))

const { GET } = await import('./route')

function thread(overrides: Partial<CommunityItem> = {}): CommunityItem {
  return {
    title: 'Alberta startup sells no-tech tractors for half price',
    url: 'https://wheelfront.com/this-alberta-startup-sells-no-tech-tractors-for-half-price/',
    sourceLabel: 'Reddit',
    upvotes: 0,
    comments: 0,
    publishedAt: '2026-09-05T12:00:00Z',
    presenceHeat: 0.6,
    ...overrides,
  }
}

async function run() {
  const headers = new Headers({ authorization: 'Bearer sekret' })
  const res = await GET(new Request('http://localhost/api/engine/community', { headers }))
  return { status: res.status, body: await res.json() }
}

describe('GET /api/engine/community lands what it can', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'sekret')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    state.industries = [{ industry_slug: 'music', user_id: 'user-1' }]
    state.itemsByIndustry = {}
    state.existingStories = []
    state.heldUrls = []
    state.insertErrors = []
    state.inserted = []
    state.updated = []
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('skips a planned insert whose URL the owner already holds outside the match window', async () => {
    state.itemsByIndustry = { music: [thread()] }
    state.heldUrls = [thread().url]

    const { status, body } = await run()

    expect(status).toBe(200)
    expect(body.inserted).toBe(0)
    expect(body.failures).toEqual([])
    expect(state.inserted).toEqual([])
  })

  it('lands a URL listed twice in one run exactly once', async () => {
    state.itemsByIndustry = {
      music: [thread(), thread({ title: 'Same thread, crossposted' })],
    }

    const { status, body } = await run()

    expect(status).toBe(200)
    expect(body.inserted).toBe(1)
    expect(state.inserted.flat().map((row) => row.url)).toEqual([thread().url])
  })

  it('drops only the loser when another writer wins a URL between the check and the insert', async () => {
    const other = thread({ url: 'https://example.com/other-thread', title: 'A different story' })
    state.itemsByIndustry = { music: [thread(), other] }
    // The batch collides, then row by row: the first URL was taken, the second lands.
    state.insertErrors = [
      { code: '23505', message: 'duplicate key value violates unique constraint' },
      { code: '23505', message: 'duplicate key value violates unique constraint' },
      null,
    ]

    const { status, body } = await run()

    expect(status).toBe(200)
    expect(body.inserted).toBe(1)
    expect(state.inserted.flat().map((row) => row.url)).toEqual([other.url])
  })

  it('carries on to the next industry when one fails, and still reports the failure', async () => {
    state.industries = [
      { industry_slug: 'music', user_id: 'user-1' },
      { industry_slug: 'marketing', user_id: 'user-1' },
    ]
    state.itemsByIndustry = {
      music: new Error('Reddit answered 429'),
      marketing: [thread({ url: 'https://example.com/marketing-thread' })],
    }

    const { status, body } = await run()

    expect(status).toBe(500)
    expect(body.failures).toEqual([{ industry: 'music', message: 'Reddit answered 429' }])
    expect(body.inserted).toBe(1)
    expect(body.industries).toEqual(['music', 'marketing'])
  })

  it('stamps a thread dated in the future at ingestion rather than trusting the feed', async () => {
    const before = Date.now()
    state.itemsByIndustry = { music: [thread({ publishedAt: '2030-01-01T00:00:00Z' })] }

    const { status } = await run()

    expect(status).toBe(200)
    const detectedAt = new Date(String(state.inserted[0][0].detected_at)).getTime()
    expect(detectedAt).toBeGreaterThanOrEqual(before)
    expect(detectedAt).toBeLessThanOrEqual(Date.now())
  })

  it('lifts the unboosted score with community heat and keeps the focus mark', async () => {
    state.itemsByIndustry = { music: [thread({ presenceHeat: 1 })] }
    const metadata = { industry: 'music', base_relevance: 0.5, focused: true }
    state.existingStories = [
      { id: 's1', title: thread().title, user_id: 'user-1', relevance_score: 0.65, metadata },
    ]

    await run()

    expect(state.updated).toHaveLength(1)
    expect(state.updated[0]).toMatchObject({
      relevance_score: 0.79,
      metadata: { industry: 'music', base_relevance: 0.7, focused: true },
    })
  })
})
