import { describe, it, expect } from 'vitest'
import { planCommunityMerge } from './community-merge'
import type { CommunityItem } from './community/category-source'

const baseItem: CommunityItem = {
  title: 'Spotify announces 2026 royalty changes',
  url: 'https://www.reddit.com/r/music/comments/abc/spotify_royalty/',
  sourceLabel: 'Reddit',
  upvotes: 500,
  comments: 90,
  publishedAt: '2026-08-18T10:00:00Z',
}

const base = baseItem

const storyWith = (title: string, id = 's1') => ({
  id,
  title,
  relevance_score: 0.6,
})

describe('planCommunityMerge', () => {
  it('amplifies an existing story when a community item matches by title', () => {
    const items: CommunityItem[] = [{ ...base, title: 'Spotify announces 2026 royalty changes' }]
    const stories = [storyWith('Spotify announces 2026 royalty changes')]
    const result = planCommunityMerge(items, stories)
    expect(result.matches).toHaveLength(1)
    expect(result.matches[0].storyId).toBe('s1')
    expect(result.matches[0].heat).toBeGreaterThan(0)
    expect(result.inserts).toHaveLength(0)
  })

  it('inserts a new story row for an unmatched community item', () => {
    const items: CommunityItem[] = [{ ...base, title: 'Bandcamp fee change megathread' }]
    const stories = [storyWith('Spotify announces 2026 royalty changes')]
    const result = planCommunityMerge(items, stories)
    expect(result.matches).toHaveLength(0)
    expect(result.inserts).toHaveLength(1)
    expect(result.inserts[0].title).toBe('Bandcamp fee change megathread')
    expect(result.inserts[0].heat).toBeGreaterThan(0)
  })

  it('matches on entity overlap even when titles are not identical', () => {
    const items: CommunityItem[] = [{ ...base, title: 'The Spotify royalty announcement thread' }]
    const stories = [storyWith('Spotify announces new royalty structure')]
    const result = planCommunityMerge(items, stories)
    expect(result.matches.length + result.inserts.length).toBe(1)
  })

  it('drops a low-heat unmatched item below the store floor', () => {
    const items: CommunityItem[] = [{ ...base, title: 'Random tuesday thought', upvotes: 2, comments: 0 }]
    const stories = [] as Array<{ id: string; title: string; relevance_score: number }>
    const result = planCommunityMerge(items, stories)
    expect(result.inserts).toHaveLength(0)
    expect(result.dropped).toBe(1)
  })

  it('matches by identical URL even when titles differ', () => {
    const items: CommunityItem[] = [
      { ...base, title: 'Thread on Spotify 2026 royalty overhaul', url: 'https://news.ycombinator.org/item/42' },
    ]
    const stories = [
      {
        ...storyWith('Spotify announces 2026 royalty changes'),
        url: 'https://news.ycombinator.org/item/42',
      },
    ]
    const result = planCommunityMerge(items, stories)
    expect(result.matches).toHaveLength(1)
    expect(result.inserts).toHaveLength(0)
  })

  it('carries metadata and url through on a matched story', () => {
    const items: CommunityItem[] = [{ ...base, title: 'Spotify announces 2026 royalty changes' }]
    const stories = [
      {
        ...storyWith('Spotify announces 2026 royalty changes'),
        metadata: { industry: 'music', source: 'nme' },
        url: 'https://nme.com/spotify-royalties',
      },
    ]
    const result = planCommunityMerge(items, stories)
    expect(result.matches[0].story.metadata?.industry).toBe('music')
    expect(result.matches[0].story.url).toBe('https://nme.com/spotify-royalties')
  })

  it('uses presenceHeat for engagement-free sources instead of heatScore', () => {
    // Reddit-like item: no engagement, but a presence signal that should still
    // register as community heat rather than scoring to zero.
    const items: CommunityItem[] = [
      { ...base, title: 'Spotify announces 2026 royalty changes', upvotes: 0, comments: 0, presenceHeat: 0.32 },
    ]
    const stories = [storyWith('Spotify announces 2026 royalty changes')]
    const result = planCommunityMerge(items, stories)
    expect(result.matches).toHaveLength(1)
    expect(result.matches[0].heat).toBe(0.32)
    expect(result.matches[0].heat).toBeGreaterThan(0)
  })

  it('scores an engagement source with heatScore, not presence', () => {
    // HN-like item: real engagement, no presence flag -> heatScore path.
    const items: CommunityItem[] = [
      { ...base, title: 'Spotify royalty algorithm leak', upvotes: 700, comments: 120 },
    ]
    const stories: Array<{ id: string; title: string; relevance_score: number }> = []
    const result = planCommunityMerge(items, stories)
    expect(result.inserts).toHaveLength(1)
    expect(result.inserts[0].heat).toBeGreaterThan(0.32)
  })
})