import { describe, expect, it } from 'vitest'
import { briefingMinStories, industryFor, selectBriefingStories } from './select'

const story = (url: string, industry?: string) => ({
  url,
  title: `Story ${url}`,
  metadata: industry ? { industry } : null,
})

describe('selectBriefingStories', () => {
  it('puts music stories ahead of higher-scoring stories from other industries', () => {
    const rows = [story('a', 'tech'), story('b', 'music'), story('c', 'politics'), story('d')]
    expect(selectBriefingStories(rows, 2).map((s) => s.url)).toEqual(['b', 'd'])
  })

  it('fills from other industries only when music runs short', () => {
    const rows = [story('a', 'tech'), story('b', 'music'), story('c', 'marketing')]
    expect(selectBriefingStories(rows, 3).map((s) => s.url)).toEqual(['b', 'a', 'c'])
  })

  it('skips duplicates and rows without a url or title', () => {
    const rows = [
      story('a', 'music'),
      story('a', 'music'),
      { url: null, title: 'x', metadata: null },
      { url: 'z', title: null, metadata: null },
    ]
    expect(selectBriefingStories(rows, 5).map((s) => s.url)).toEqual(['a'])
  })
})

describe('selectBriefingStories with repeated news', () => {
  const row = (url: string, title: string, relevance_score: number, industry = 'music') => ({
    url,
    title,
    relevance_score,
    metadata: { industry },
  })

  // Shaped on the 13 December 2026 briefing, which carried the Gotye story
  // three times and the BBC piece twice.
  const thirteenth = [
    row('g1', 'Gotye sues Doechii for $10m, claiming uncleared sampling in Anxiety', 0.87),
    row('g2', 'Gotye sues Doechii over ‘Anxiety,’ claims she never cleared the sample - NME', 0.85),
    row('b1', 'Cuts could be hitting the BBC – but what will it mean for new music?', 0.85),
    row('b2', 'Cuts could be hitting the BBC – but what will it mean for new music? - NME', 0.85),
    row('m1', 'Tributes paid after ‘American Pie’ legend Don McLean dies, aged 81', 0.85),
    row('u1', 'Universal Music Group and Temasek to form $800m joint venture', 0.85),
  ]

  it('shows each piece of news once', () => {
    expect(selectBriefingStories(thirteenth, 5).map((s) => s.url)).toEqual(['g1', 'b1', 'u1'])
  })

  it('leaves out a death and gives its place to the next story', () => {
    const urls = selectBriefingStories(thirteenth, 3).map((s) => s.url)
    expect(urls).not.toContain('m1')
    expect(urls).toHaveLength(3)
  })

  it('ranks equal scores by how many feeds carried the story', () => {
    const rows = [
      row('solo', 'Faith No More Announce First Show in 10 Years', 0.85),
      row('v1', 'Vevo to shut down in 2027 as Sony Music and UMG take over operations', 0.85),
      row('v2', 'VEVO Announces Sale to Sony Music & UMG and Will Phase Out', 0.85),
    ]
    expect(selectBriefingStories(rows, 2).map((s) => s.url)).toEqual(['v1', 'solo'])
  })

  it('still puts a higher score ahead of wider coverage', () => {
    const rows = [
      row('v1', 'Vevo to shut down in 2027 as Sony Music and UMG take over operations', 0.85),
      row('v2', 'VEVO Announces Sale to Sony Music & UMG and Will Phase Out', 0.85),
      row('top', 'Faith No More Announce First Show in 10 Years', 0.92),
    ]
    expect(selectBriefingStories(rows, 2).map((s) => s.url)).toEqual(['top', 'v1'])
  })
})

describe('industryFor', () => {
  it('treats a story with no industry as music, the scanner default', () => {
    expect(industryFor(null)).toBe('music')
    expect(industryFor({ industry: 'tech' })).toBe('tech')
  })
})

describe('briefingMinStories', () => {
  it('needs the full five unless told otherwise', () => {
    expect(briefingMinStories(5, {})).toBe(5)
    expect(briefingMinStories(5, { BRIEFING_MIN_STORIES: 'lots' })).toBe(5)
  })

  it('lets a one-person install send a single story', () => {
    expect(briefingMinStories(5, { BRIEFING_MIN_STORIES: '1' })).toBe(1)
  })

  it('stays between one and the most a briefing holds', () => {
    expect(briefingMinStories(5, { BRIEFING_MIN_STORIES: '0' })).toBe(1)
    expect(briefingMinStories(5, { BRIEFING_MIN_STORIES: '12' })).toBe(5)
  })
})
