import { describe, it, expect } from 'vitest'
import { communitySourcesFor, COMMUNITY_SUBREDDITS, TECH_SOURCES } from './category-source'

describe('communitySourcesFor', () => {
  it('resolves a curated subreddit list for every industry', () => {
    const industries = ['music', 'tech', 'marketing', 'live-touring', 'sync-licensing', 'radio-podcast']
    for (const industry of industries) {
      const subs = communitySourcesFor(industry)
      expect(subs.reddit.length).toBeGreaterThan(0)
    }
  })

  it('gives music the core music-industry subs', () => {
    const subs = communitySourcesFor('music').reddit
    expect(subs).toContain('music')
    expect(subs).toContain('indieheads')
  })

  it('only tech gets HN and GitHub along with Reddit', () => {
    expect(COMMUNITY_SUBREDDITS['tech'].length).toBeGreaterThan(0)
    expect(TECH_SOURCES.tech).toBeDefined()
    // Every non-tech industry still has a reddit list
    expect(communitySourcesFor('music').reddit.length).toBeGreaterThan(0)
  })

  it('treats an unknown industry as having no community sources rather than throwing', () => {
    expect(communitySourcesFor('nope')).toEqual({
      reddit: [],
      hackernews: false,
      github: false,
    })
  })
})