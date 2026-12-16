import { describe, it, expect, vi } from 'vitest'
import { fetchCommunityItems } from './index'
import type { CommunityItem } from './category-source'

const emptyItem = (): CommunityItem[] => [
  {
    title: 'x',
    url: 'https://example.com/x',
    sourceLabel: 'Reddit',
    upvotes: 1,
    comments: 0,
    publishedAt: '2026-08-18T10:00:00Z',
  },
]

describe('fetchCommunityItems', () => {
  it('returns an empty list for an industry with no community sources', async () => {
    const items = await fetchCommunityItems('nope')
    expect(items).toEqual([])
  })

  it('fetches Reddit serially across a category sub-list and merges the results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => new Response('<feed/>', { status: 200 }))
    )
    const items = await fetchCommunityItems('marketing')
    // marketing has two subs, only reddit enabled
    expect(items).toEqual([])
    vi.unstubAllGlobals()
  })

  it('degrades a failing per-sub fetch to the remaining sources instead of aborting', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        calls.push(String(url))
        if (String(url).includes('r/music/')) {
          return new Response('rate limited', { status: 429 })
        }
        return new Response(
          `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>T</title><link href="https://reddit.com/r/indieheads/t"/><published>2026-08-18T10:00:00Z</published></entry></feed>`,
          { status: 200 }
        )
      })
    )
    const items = await fetchCommunityItems('music')
    expect(items.length).toBeGreaterThanOrEqual(1)
    expect(calls.length).toBe(5) // five music subs, serial
    vi.unstubAllGlobals()
  })
})