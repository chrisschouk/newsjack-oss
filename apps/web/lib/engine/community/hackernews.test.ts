import { describe, it, expect, vi } from 'vitest'
import { fetchHackerNewsItems } from './hackernews'

const algoliaFixture = {
  hits: [
    {
      title: 'The music licensing mess nobody is talking about',
      objectID: 'h123',
      points: 412,
      num_comments: 89,
      created_at: '2026-08-18T11:00:00.000Z',
      url: 'https://example.com/licensing',
    },
    {
      title: 'Show HN: An open-source royalty dashboard',
      objectID: 'h456',
      points: 55,
      num_comments: 12,
      created_at: '2026-08-17T08:00:00.000Z',
    },
  ],
}

describe('fetchHackerNewsItems', () => {
  it('maps Algolia points and comment counts into normalised items', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(algoliaFixture), { status: 200 }))
    )
    const items = await fetchHackerNewsItems()
    expect(items.length).toBe(2)
    expect(items[0]).toMatchObject({
      title: 'The music licensing mess nobody is talking about',
      sourceLabel: 'Hacker News',
      upvotes: 412,
      comments: 89,
      publishedAt: '2026-08-18T11:00:00.000Z',
    })
    expect(items[0].url).toBe('https://example.com/licensing')
    vi.unstubAllGlobals()
  })

  it('uses the HN discussion link when a hit has no external URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(algoliaFixture), { status: 200 }))
    )
    const items = await fetchHackerNewsItems()
    expect(items[1].url).toContain('news.ycombinator.com/item?id=h456')
    vi.unstubAllGlobals()
  })

  it('returns an empty list when the Algolia API is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 503 })))
    const items = await fetchHackerNewsItems()
    expect(items).toEqual([])
    vi.unstubAllGlobals()
  })
})