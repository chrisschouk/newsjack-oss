import { describe, expect, it } from 'vitest'
import {
  briefingMinStories,
  industryFor,
  publiclyScored,
  selectBriefingStories,
  sourceFor,
} from './select'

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

describe('publiclyScored', () => {
  const row = (url: string, relevance_score: number, base_relevance?: number) => ({
    url,
    title: `Story ${url}`,
    relevance_score,
    metadata: base_relevance === undefined ? { industry: 'music' } : { base_relevance },
  })

  it("ranks by the score without one reader's keyword boost", () => {
    const rows = [row('boosted', 1, 0.85), row('strong', 0.92), row('plain', 0.7)]
    expect(publiclyScored(rows, 0.6).map((r) => [r.url, r.relevance_score])).toEqual([
      ['strong', 0.92],
      ['boosted', 0.85],
      ['plain', 0.7],
    ])
  })

  it('drops a story that only cleared the floor because of a boost', () => {
    expect(publiclyScored([row('boosted', 0.7, 0.55)], 0.6)).toEqual([])
  })
})

describe('blurbs and sources', () => {
  const title = 'Sky Ferreira says she was treated like garbage over Wuthering Heights soundtrack'
  const copy = (url: string, summary: string) => ({
    url,
    title,
    summary,
    relevance_score: 0.82,
    metadata: { industry: 'music' },
  })

  it("borrows another feed's summary when the lead copy only repeats the headline", () => {
    const rows = [copy('google', `${title} Stereogum`), copy('direct', 'She wrote four songs.')]
    expect(selectBriefingStories(rows, 5)).toMatchObject([
      { url: 'google', summary: 'She wrote four songs.' },
    ])
  })

  it('prefers a story with a real summary when score and coverage tie', () => {
    const rows = [
      copy('google', title),
      { ...copy('other', 'Tickets cost £20.'), title: 'Parquet Courts play Brooklyn' },
    ]
    expect(selectBriefingStories(rows, 1).map((s) => s.url)).toEqual(['other'])
  })

  it('names the publisher rather than the Google News search it came from', () => {
    const feed = 'Google News: music industry'
    expect(sourceFor({ industry: 'music', publisher: 'Stereogum' }, feed)).toBe('Stereogum')
    expect(sourceFor({ industry: 'music' }, 'NME')).toBe('NME')
    expect(sourceFor(null, null)).toBe('unknown')
  })
})

describe('scores judged against one reader focus', () => {
  const row = (url: string, title: string, relevance_score: number, focused = false) => ({
    url,
    title,
    relevance_score,
    metadata: focused ? { industry: 'music', focused: true } : { industry: 'music' },
  })
  const briefing = (rows: Array<ReturnType<typeof row>>, limit: number) =>
    selectBriefingStories(publiclyScored(rows, 0.6), limit).map((s) => [s.url, s.relevance_score])

  it('uses the unfocused score when a story has both', () => {
    const rows = [
      row('vevo', 'Vevo to shut down as Sony takes over', 0.95, true),
      row('vevo', 'Vevo to shut down as Sony takes over', 0.65),
      row('prs', 'PRS reveals final distributions', 0.78),
    ]
    expect(briefing(rows, 5)).toEqual([
      ['prs', 0.78],
      ['vevo', 0.65],
    ])
  })

  it('keeps focused stories to fill a short day, so the briefing never shrinks', () => {
    const rows = [
      row('niche', 'Grassroots venue saved in Leeds', 0.95, true),
      row('prs', 'PRS reveals final distributions', 0.7),
    ]
    expect(briefing(rows, 1)).toEqual([['prs', 0.7]])
    expect(briefing(rows, 2)).toEqual([
      ['prs', 0.7],
      ['niche', 0.95],
    ])
  })

  it('puts the newer story first when score and coverage tie', () => {
    const older = {
      ...row('old', 'Parquet Courts play Brooklyn', 0.85),
      detected_at: '2026-12-20T01:00:00Z',
    }
    const newer = {
      ...row('new', 'Lil Wayne biopic heads to A24', 0.85),
      detected_at: '2026-12-20T09:00:00Z',
    }
    expect(briefing([older, newer], 2).map(([url]) => url)).toEqual(['new', 'old'])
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
