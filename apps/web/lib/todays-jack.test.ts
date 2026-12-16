import { describe, it, expect } from 'vitest'
import {
  selectTodaysJack,
  jackMetaLine,
  jackDraftHref,
  jackOriginLabel,
  jackBriefingHref,
  type UserStoryRow,
} from './todays-jack'
import type { BriefingStory } from './briefings-data'

const userRow: UserStoryRow = {
  id: 'story-1',
  title: 'Spotify changes payout thresholds',
  summary: 'A thousand-stream floor lands in January.',
  source_name: 'Music Business Worldwide',
  url: 'https://example.com/spotify',
  relevance_score: 0.82,
  urgency: 'high',
}

const briefingStory: BriefingStory = {
  id: 'brief-1',
  title: 'Editorial lead story',
  summary: 'The shared pick for the day.',
  source: 'Hypebot',
  sourceUrl: 'https://example.com/hypebot',
  relevanceScore: 88,
  viralPotential: 70,
  urgency: 'critical',
  topicSlug: 'streaming',
  topicLabel: 'Streaming',
  angles: [{ text: 'Lead with what it costs a working artist.' }] as BriefingStory['angles'],
  postingWindow: 'Next 6 hours peak.',
}

describe('selectTodaysJack', () => {
  it("prefers the user's own story over the editorial briefing", () => {
    const jack = selectTodaysJack(userRow, briefingStory)
    expect(jack?.origin).toBe('yours')
    expect(jack?.title).toBe('Spotify changes payout thresholds')
    expect(jack?.storyId).toBe('story-1')
  })

  it('converts the 0-1 story score to a percentage', () => {
    expect(selectTodaysJack(userRow, null)?.relevancePercent).toBe(82)
  })

  it('leaves the briefing score alone, because it is already 0-100', () => {
    expect(selectTodaysJack(null, briefingStory)?.relevancePercent).toBe(88)
  })

  it('falls back to the briefing so a brand new account still sees something', () => {
    const jack = selectTodaysJack(null, briefingStory)
    expect(jack?.origin).toBe('editorial')
    expect(jack?.angle).toBe('Lead with what it costs a working artist.')
  })

  it('returns null when there is neither', () => {
    expect(selectTodaysJack(null, null)).toBeNull()
  })

  it("carries no angle for a user's own story, because the column does not exist", () => {
    expect(selectTodaysJack(userRow, briefingStory)?.angle).toBeNull()
  })

  it('drops an urgency value that is not one of the four', () => {
    expect(selectTodaysJack({ ...userRow, urgency: 'spicy' }, null)?.urgency).toBeNull()
  })

  it('survives a story with no score, source or url', () => {
    const sparse: UserStoryRow = {
      ...userRow,
      summary: null,
      source_name: null,
      url: null,
      relevance_score: null,
      urgency: null,
    }
    const jack = selectTodaysJack(sparse, null)
    expect(jack?.relevancePercent).toBeNull()
    expect(jack?.summary).toBe('')
    expect(jack?.sourceUrl).toBe('')
  })

  it('clamps a score outside 0-1 rather than reporting over 100 per cent', () => {
    expect(selectTodaysJack({ ...userRow, relevance_score: 1.4 }, null)?.relevancePercent).toBe(100)
  })
})

describe('jackMetaLine', () => {
  it('joins source, relevance and urgency', () => {
    expect(jackMetaLine(selectTodaysJack(userRow, null)!)).toBe(
      'Music Business Worldwide · 82% relevant · high'
    )
  })

  it('omits what is missing rather than leaving empty separators', () => {
    const sparse = selectTodaysJack(
      { ...userRow, source_name: null, relevance_score: null, urgency: null },
      null
    )!
    expect(jackMetaLine(sparse)).toBe('')
  })
})

describe('jackDraftHref', () => {
  it("points at the story row when it is one of the user's own", () => {
    expect(jackDraftHref(selectTodaysJack(userRow, null)!)).toBe(
      '/dashboard/content/generate?story=story-1'
    )
  })

  it('carries the article inline for an editorial pick, which has no row', () => {
    const href = jackDraftHref(selectTodaysJack(null, briefingStory)!)
    expect(href).toContain('title=Editorial+lead+story')
    expect(href).toContain('url=https%3A%2F%2Fexample.com%2Fhypebot')
    expect(href).not.toContain('story=')
  })

  it('truncates a long summary so the query string stays sane', () => {
    const long = { ...briefingStory, summary: 'x'.repeat(500) }
    const href = jackDraftHref(selectTodaysJack(null, long)!)
    expect(new URL(href, 'https://newsjack.cc').searchParams.get('summary')).toHaveLength(300)
  })
})

describe('jackOriginLabel', () => {
  it('names which content model the card is showing', () => {
    expect(jackOriginLabel(selectTodaysJack(userRow, null)!)).toBe('from your industries')
    expect(jackOriginLabel(selectTodaysJack(null, briefingStory)!)).toBe("editor's pick")
  })
})

describe('jackBriefingHref', () => {
  it('points at the day when there is a briefing', () => {
    expect(jackBriefingHref({ date: '2026-08-31' })).toBe('/briefings/2026-08-31')
  })

  it('falls back to the index rather than vanishing', () => {
    expect(jackBriefingHref(undefined)).toBe('/briefings')
  })
})
