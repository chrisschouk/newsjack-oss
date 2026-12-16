import { describe, expect, it, vi } from 'vitest'
import type { PublicBriefing } from '@/lib/briefings-public'
import {
  briefingDateFromPath,
  draftUrlFor,
  fetchBriefings,
  getBriefTool,
  listRecentBriefingsTool,
  searchAngles,
  searchAnglesTool,
  searchTerms,
  termMatches,
} from './briefings'

function story(
  id: string,
  title: string,
  extra: Partial<PublicBriefing['stories'][number]> = {}
): PublicBriefing['stories'][number] {
  return {
    id,
    title,
    summary: `${title} summary`,
    source: 'Music Business Worldwide',
    sourceUrl: 'https://www.musicbusinessworldwide.com/x',
    relevanceScore: 70,
    viralPotential: 60,
    urgency: 'medium',
    topicSlug: 'streaming',
    topicLabel: 'Streaming',
    angles: [
      { platform: 'twitter', text: `Tweet about ${title}` },
      { platform: 'linkedin', text: `LinkedIn take on ${title}` },
    ],
    postingWindow: '24 hours',
    ...extra,
  }
}

const BRIEFINGS: PublicBriefing[] = [
  {
    date: '2026-09-05',
    headline: 'Today',
    intro: 'intro',
    stories: [
      story('a', 'Spotify opens AI playlist tools to indie labels', { relevanceScore: 88 }),
      story('b', 'Vinyl pressing delays hit Q4 release schedules', { relevanceScore: 75 }),
    ],
  },
  {
    date: '2026-09-04',
    headline: 'Yesterday',
    intro: 'intro',
    stories: [story('c', 'Spotify raises UK premium price again', { relevanceScore: 92 })],
  },
]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('searchTerms', () => {
  it('drops filler, keeps "AI", and lower-cases the rest', () => {
    expect(searchTerms('What is the news about Spotify AI playlists?')).toEqual([
      'spotify',
      'ai',
      'playlists',
    ])
  })
})

describe('termMatches', () => {
  it('matches whole words, with a prefix only for longer terms', () => {
    const words = ['spotify', 'raises', 'uk', 'price', 'again', 'playlists']
    expect(termMatches('ai', words)).toBe(false)
    expect(termMatches('uk', words)).toBe(true)
    expect(termMatches('playlist', words)).toBe(true)
    expect(termMatches('rais', words)).toBe(true)
  })
})

describe('searchAngles', () => {
  it('ranks by matched terms before the story’s own score', () => {
    const matches = searchAngles(BRIEFINGS, 'Spotify AI playlist')
    expect(matches.map((m) => m.story.id)).toEqual(['a', 'c'])
    expect(matches[0].matchedTerms).toBe(3)
    expect(matches[1].matchedTerms).toBe(1)
  })

  it('filters angles to one platform when asked and keeps the draft link', () => {
    const [match] = searchAngles(BRIEFINGS, 'vinyl', { platform: 'linkedin' })
    expect(match.story.id).toBe('b')
    expect(match.angles).toEqual([
      {
        platform: 'linkedin',
        text: 'LinkedIn take on Vinyl pressing delays hit Q4 release schedules',
      },
    ])
    expect(match.draftUrl).toBe(draftUrlFor(BRIEFINGS[0].stories[1]))
    expect(match.draftUrl).toContain('/dashboard/content/generate?title=Vinyl')
  })

  it('returns the latest briefing in order for an empty query', () => {
    expect(searchAngles(BRIEFINGS, '').map((m) => m.story.id)).toEqual(['a', 'b'])
  })

  it('bounds the limit', () => {
    expect(searchAngles(BRIEFINGS, 'spotify', { limit: 1 })).toHaveLength(1)
    expect(searchAngles(BRIEFINGS, 'spotify', { limit: 999 })).toHaveLength(2)
  })
})

describe('briefingDateFromPath', () => {
  it('reads the date off a briefing page and nothing else', () => {
    expect(briefingDateFromPath('/briefings/2026-09-05')).toBe('2026-09-05')
    expect(briefingDateFromPath('/briefings/2026-09-05/')).toBe('2026-09-05')
    expect(briefingDateFromPath('/briefings')).toBeNull()
    expect(briefingDateFromPath('/dashboard/stories')).toBeNull()
  })
})

describe('fetchBriefings', () => {
  it('asks for one date, passes the agent’s signal through and sends no credentials', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ briefing: BRIEFINGS[0] }))
    const signal = new AbortController().signal

    const result = await fetchBriefings(fetcher, { date: '2026-09-05' }, signal)

    expect(result).toEqual([BRIEFINGS[0]])
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/briefings?date=2026-09-05')
    expect(init.signal).toBe(signal)
    expect(init.credentials).toBe('omit')
  })

  it('treats a 404 as no briefing rather than a fault', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ error: 'none' }, 404))
    expect(await fetchBriefings(fetcher, { date: '2020-01-01' })).toEqual([])
  })
})

describe('get_brief', () => {
  const signal = new AbortController().signal

  it('defaults to the briefing on the current page', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ briefing: BRIEFINGS[1] }))
    const tool = getBriefTool(fetcher, () => '/briefings/2026-09-04')

    const result = (await tool.execute({}, { signal })) as {
      date: string
      stories: Array<{ draftUrl: string }>
    }

    expect(fetcher.mock.calls[0][0]).toBe('/api/briefings?date=2026-09-04')
    expect(result.date).toBe('2026-09-04')
    expect(result.stories[0].draftUrl).toContain('/dashboard/content/generate?')
  })

  it('falls back to the latest briefing anywhere else', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ briefings: [BRIEFINGS[0]] }))
    const tool = getBriefTool(fetcher, () => '/')

    await tool.execute({}, { signal })

    expect(fetcher.mock.calls[0][0]).toBe('/api/briefings?limit=1')
  })

  it('is read-only and flags its output as untrusted', () => {
    const tool = getBriefTool(vi.fn(), () => '/')
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
      consequentialHint: false,
    })
  })

  it('refuses a malformed date before making a request', async () => {
    const fetcher = vi.fn()
    const tool = getBriefTool(fetcher, () => '/')
    await expect(tool.execute({ date: 'yesterday' }, { signal })).rejects.toThrow('YYYY-MM-DD')
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('list_recent_briefings', () => {
  it('asks for the index only and returns dates, headlines and URLs', async () => {
    const index = [
      {
        date: '2026-09-05',
        headline: 'Today',
        url: 'https://newsjack.cc/briefings/2026-09-05',
        storyCount: 5,
      },
      {
        date: '2026-09-04',
        headline: 'Yesterday',
        url: 'https://newsjack.cc/briefings/2026-09-04',
        storyCount: 5,
      },
    ]
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ briefings: index }))
    const tool = listRecentBriefingsTool(fetcher)
    const signal = new AbortController().signal

    const result = (await tool.execute({ limit: 2 }, { signal })) as {
      count: number
      briefings: typeof index
    }

    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/briefings?limit=2&index=1')
    expect(init.signal).toBe(signal)
    expect(init.credentials).toBe('omit')
    expect(result.count).toBe(2)
    expect(result.briefings).toEqual(index)
    expect(Object.keys(result.briefings[0])).not.toContain('stories')
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: false,
      consequentialHint: false,
    })
  })

  it('bounds the limit', async () => {
    const fetcher = vi.fn().mockImplementation(async () => jsonResponse({ briefings: [] }))
    const tool = listRecentBriefingsTool(fetcher)
    const signal = new AbortController().signal
    await tool.execute({}, { signal })
    await tool.execute({ limit: 500 }, { signal })
    expect(fetcher.mock.calls.map((c) => c[0])).toEqual([
      '/api/briefings?limit=7&index=1',
      '/api/briefings?limit=30&index=1',
    ])
  })
})

describe('search_angles', () => {
  it('searches a two-week window and reports what it covered', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ briefings: BRIEFINGS }))
    const tool = searchAnglesTool(fetcher)

    const result = (await tool.execute(
      { query: 'spotify', platform: 'twitter' },
      { signal: new AbortController().signal }
    )) as {
      matches: Array<{ angles: unknown[] }>
      searched: { briefings: number; from: string; to: string }
    }

    expect(fetcher.mock.calls[0][0]).toBe('/api/briefings?limit=14')
    expect(result.searched).toEqual({ briefings: 2, from: '2026-09-04', to: '2026-09-05' })
    expect(result.matches).toHaveLength(2)
    expect(result.matches[0].angles).toHaveLength(1)
    expect(tool.annotations?.untrustedContentHint).toBe(true)
  })
})
