import { describe, it, expect, beforeEach } from 'vitest'
import {
  communityCacheKey,
  isFresh,
  writeCommunityCache,
  readCommunityCache,
  CACHE_TTL_MS,
  type CommunityCacheClient,
} from './community-cache'

describe('communityCacheKey', () => {
  it('builds a stable key from source kind, industry, and cache key', () => {
    expect(communityCacheKey('reddit', 'music', 'music')).toBe('reddit:music:music')
    expect(communityCacheKey('hackernews', 'tech', 'tech')).toBe('hackernews:tech:tech')
  })

  it('distinguishes two different subreddit keys in the same industry', () => {
    expect(communityCacheKey('reddit', 'music', 'music')).not.toBe(
      communityCacheKey('reddit', 'music', 'indieheads')
    )
  })
})

describe('isFresh', () => {
  it('treats a recently cached stamp as fresh', () => {
    const recent = new Date(Date.now() - CACHE_TTL_MS / 2).toISOString()
    expect(isFresh(recent)).toBe(true)
  })

  it('treats an expired stamp as stale', () => {
    const old = new Date(Date.now() - CACHE_TTL_MS - 60_000).toISOString()
    expect(isFresh(old)).toBe(false)
  })
})

describe('writeCommunityCache + readCommunityCache round-trip', () => {
  // An in-memory fake that mimics the delete-then-insert and newest-row
  // read contract of the Supabase community_cache table. Deliberately loose so
  // it double-checks the adapters' duck-typed surface, not postgres itself.
  function makeClient(): {
    client: CommunityCacheClient
    rows: Array<{
      source_kind: string
      industry_slug: string
      cache_key: string
      payload: unknown
      cached_at: string
    }>
  } {
    let rows: Array<{
      source_kind: string
      industry_slug: string
      cache_key: string
      payload: unknown
      cached_at: string
    }> = []
    const fakeTable = {
      delete: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => {
              const kept = rows.filter(
                (r) =>
                  !(
                    r.source_kind === 'reddit' &&
                    r.industry_slug === 'music' &&
                    r.cache_key === 'music'
                  )
              )
              rows.length = 0
              rows.push(...kept)
              return { error: null }
            },
          }),
        }),
      }),
      insert: (r: Record<string, unknown>) => {
        rows.push({ ...(r as object), cached_at: new Date().toISOString() } as never)
        return { error: null }
      },
      select: () => ({
        eq: (col: string, val: string) => ({
          eq: (col2: string, val2: string) => ({
            eq: (col3: string, val3: string) => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: () => ({
                    data:
                      rows
                        .filter(
                          (r) =>
                            r.source_kind === val &&
                            r.industry_slug === val2 &&
                            r.cache_key === val3
                        )
                        .sort(
                          (a, b) =>
                            new Date(b.cached_at).getTime() - new Date(a.cached_at).getTime()
                        )[0] ?? null,
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }
    const client = {
      from: () => fakeTable,
    } as unknown as CommunityCacheClient
    return { client, rows }
  }

  it('writes then reads the same payload fresh', async () => {
    const { client, rows } = makeClient()
    const payload = [{ title: 'Spotify royalties', heat: 0.8 }]
    await writeCommunityCache(client, 'reddit', 'music', 'music', payload)
    const read = await readCommunityCache(client, 'reddit', 'music', 'music')
    expect(rows).toHaveLength(1)
    expect(read).toEqual(payload)
  })

  it('replaces a prior row for the same key', async () => {
    const { client, rows } = makeClient()
    await writeCommunityCache(client, 'reddit', 'music', 'music', [{ v: 1 }])
    const payload = [{ v: 2 }]
    await writeCommunityCache(client, 'reddit', 'music', 'music', payload)
    const read = await readCommunityCache(client, 'reddit', 'music', 'music')
    expect(rows).toHaveLength(1)
    expect(read).toEqual(payload)
  })

  it('returns null when no row exists', async () => {
    const { client } = makeClient()
    const read = await readCommunityCache(client, 'reddit', 'music', 'music')
    expect(read).toBeNull()
  })
})
