import type {
  BriefingIndexEntry,
  PublicBriefing,
  PublicBriefingStory,
} from '@/lib/briefings-public'
import type { StoryAngle } from '@/lib/briefings-data'
import type { ModelContextTool, ToolInput } from '../model-context'

export type Fetcher = typeof fetch

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DEFAULT_SEARCH_WINDOW = 14
const DEFAULT_RESULTS = 5
const MAX_RESULTS = 20
const DEFAULT_INDEX_LENGTH = 7
const MAX_INDEX_LENGTH = 30

/**
 * Fetches only what the caller asked for and passes the agent's signal on, so
 * a cancelled tool call is a cancelled request rather than a wasted one.
 */
export async function fetchBriefings(
  fetcher: Fetcher,
  query: { date: string } | { limit: number },
  signal?: AbortSignal
): Promise<PublicBriefing[]> {
  const params = new URLSearchParams()
  if ('date' in query) params.set('date', query.date)
  else params.set('limit', String(query.limit))

  const response = await fetcher(`/api/briefings?${params}`, {
    credentials: 'omit',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (response.status === 404) return []
  if (!response.ok)
    throw new Error(`Briefings are unavailable right now (HTTP ${response.status}).`)

  const body = (await response.json()) as {
    briefing?: PublicBriefing
    briefings?: PublicBriefing[]
  }
  if (body.briefing) return [body.briefing]
  return body.briefings ?? []
}

/** The index only: dates, headlines and URLs, no story text. */
export async function fetchBriefingIndex(
  fetcher: Fetcher,
  limit: number,
  signal?: AbortSignal
): Promise<BriefingIndexEntry[]> {
  const response = await fetcher(`/api/briefings?limit=${limit}&index=1`, {
    credentials: 'omit',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok)
    throw new Error(`Briefings are unavailable right now (HTTP ${response.status}).`)
  const body = (await response.json()) as { briefings?: BriefingIndexEntry[] }
  return body.briefings ?? []
}

/** The date a `/briefings/YYYY-MM-DD` page is showing, or null elsewhere. */
export function briefingDateFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/briefings\/(\d{4}-\d{2}-\d{2})\/?$/)
  return match ? match[1] : null
}

/** The same link the page's "Draft this post" button carries. */
export function draftUrlFor(story: PublicBriefingStory): string {
  const params = new URLSearchParams({
    title: story.title,
    summary: story.summary.slice(0, 300),
    src: story.source,
    url: story.sourceUrl,
  })
  return `/dashboard/content/generate?${params}`
}

/**
 * Filler that would match everything. Two-letter words are listed rather than
 * dropped by length because "AI" is the most common two-letter query in this
 * product and it has to count.
 */
const STOP_WORDS = new Set([
  'a',
  'an',
  'as',
  'at',
  'be',
  'by',
  'do',
  'if',
  'in',
  'is',
  'it',
  'me',
  'my',
  'no',
  'of',
  'on',
  'or',
  'so',
  'to',
  'up',
  'us',
  'we',
  'the',
  'and',
  'for',
  'with',
  'about',
  'from',
  'that',
  'this',
  'what',
  'any',
  'are',
  'news',
  'story',
  'stories',
  'angle',
  'angles',
  'post',
  'posts',
])

export function searchTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((term) => term.length >= 2 && !STOP_WORDS.has(term))
    )
  )
}

export interface AngleMatch {
  date: string
  story: {
    id: string
    title: string
    summary: string
    source: string
    sourceUrl: string
    topic: string
    relevanceScore: number
    viralPotential: number
    urgency: PublicBriefingStory['urgency']
    postingWindow: string
  }
  angles: StoryAngle[]
  draftUrl: string
  /** How many of the query's terms the story matched. */
  matchedTerms: number
}

/** Every word in the story, so a term matches words and not fragments of them. */
function storyWords(story: PublicBriefingStory): string[] {
  return [story.title, story.summary, story.topicLabel, ...story.angles.map((a) => a.text)]
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

const PREFIX_MATCH_FROM = 4

/**
 * Whole-word matching, with a prefix allowed for longer terms so "playlist"
 * finds "playlists". Short terms must match exactly: "ai" is a query about
 * AI, not about "raises" or "again".
 */
export function termMatches(term: string, words: readonly string[]): boolean {
  if (term.length < PREFIX_MATCH_FROM) return words.includes(term)
  return words.some((word) => word.startsWith(term))
}

function toMatch(
  date: string,
  story: PublicBriefingStory,
  matchedTerms: number,
  platform?: StoryAngle['platform']
): AngleMatch {
  return {
    date,
    story: {
      id: story.id,
      title: story.title,
      summary: story.summary,
      source: story.source,
      sourceUrl: story.sourceUrl,
      topic: story.topicLabel,
      relevanceScore: story.relevanceScore,
      viralPotential: story.viralPotential,
      urgency: story.urgency,
      postingWindow: story.postingWindow,
    },
    angles: platform ? story.angles.filter((a) => a.platform === platform) : story.angles,
    draftUrl: draftUrlFor(story),
    matchedTerms,
  }
}

/**
 * Stories across the given briefings that mention the query, best first.
 *
 * Plain term matching over title, summary, topic and the angles themselves.
 * Ranked by how many terms hit, then by the story's own relevance score, so
 * a story that matches every word beats a higher-scored story that matches
 * one. An empty query returns the most recent briefing's stories in order.
 */
export function searchAngles(
  briefings: readonly PublicBriefing[],
  query: string,
  options: { platform?: StoryAngle['platform']; limit?: number } = {}
): AngleMatch[] {
  const limit = Math.min(Math.max(options.limit ?? DEFAULT_RESULTS, 1), MAX_RESULTS)
  const terms = searchTerms(query)

  if (terms.length === 0) {
    const [latest] = briefings
    if (!latest) return []
    return latest.stories.slice(0, limit).map((s) => toMatch(latest.date, s, 0, options.platform))
  }

  const matches: AngleMatch[] = []
  for (const briefing of briefings) {
    for (const story of briefing.stories) {
      const words = storyWords(story)
      const hits = terms.filter((term) => termMatches(term, words)).length
      if (hits > 0) matches.push(toMatch(briefing.date, story, hits, options.platform))
    }
  }

  return matches
    .sort(
      (a, b) =>
        b.matchedTerms - a.matchedTerms ||
        b.story.relevanceScore - a.story.relevanceScore ||
        b.date.localeCompare(a.date)
    )
    .slice(0, limit)
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function optionalPlatform(value: unknown): StoryAngle['platform'] | undefined {
  return value === 'twitter' || value === 'linkedin' ? value : undefined
}

function optionalInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : undefined
}

/**
 * `list_recent_briefings`: the last N public briefings as dates, headlines and
 * URLs. No story text, so nothing in the output needs the untrusted hint.
 */
export function listRecentBriefingsTool(fetcher: Fetcher): ModelContextTool {
  return {
    name: 'list_recent_briefings',
    title: 'List recent daily briefings',
    description:
      'The most recent public NewsJack daily briefings: date, headline and URL for each, newest first. Headlines and URLs only; use get_brief with a date for the stories and angles.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_INDEX_LENGTH,
          description: `How many briefings to list. Default ${DEFAULT_INDEX_LENGTH}.`,
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: false, consequentialHint: false },
    execute: async (input: ToolInput, { signal }) => {
      const limit = Math.min(
        Math.max(optionalInteger(input.limit) ?? DEFAULT_INDEX_LENGTH, 1),
        MAX_INDEX_LENGTH
      )
      const briefings = await fetchBriefingIndex(fetcher, limit, signal)
      return { count: briefings.length, index: 'https://newsjack.cc/briefings', briefings }
    },
  }
}

/**
 * `get_brief`: the daily briefing. On a `/briefings/<date>` page the default
 * is that day, so "summarise this brief" needs no arguments; anywhere else it
 * is the latest one published.
 */
export function getBriefTool(fetcher: Fetcher, currentPath: () => string): ModelContextTool {
  return {
    name: 'get_brief',
    title: 'Get the daily briefing',
    description:
      'The NewsJack daily briefing: the top-scored music industry stories of the day, each with a Twitter angle, a LinkedIn angle and the posting window before the story goes stale. Defaults to the briefing on the current page, or the latest one. Story text comes from external news sources.',
    inputSchema: {
      type: 'object',
      properties: {
        date: {
          type: 'string',
          pattern: '^\\d{4}-\\d{2}-\\d{2}$',
          description: 'A briefing date, YYYY-MM-DD. Omit for the current page or the latest.',
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
    execute: async (input: ToolInput, { signal }) => {
      const requested = optionalString(input.date)
      if (requested && !DATE.test(requested)) throw new Error('date must be YYYY-MM-DD.')
      const date = requested ?? briefingDateFromPath(currentPath())

      const [briefing] = await fetchBriefings(fetcher, date ? { date } : { limit: 1 }, signal)
      if (!briefing) {
        throw new Error(
          date ? `There is no briefing for ${date}.` : 'No briefing is published yet.'
        )
      }
      return {
        ...briefing,
        url: `/briefings/${briefing.date}`,
        stories: briefing.stories.map((story) => ({ ...story, draftUrl: draftUrlFor(story) })),
      }
    },
  }
}

/** `search_angles`: find newsjacking angles on a topic across recent briefings. */
export function searchAnglesTool(fetcher: Fetcher): ModelContextTool {
  return {
    name: 'search_angles',
    title: 'Search newsjacking angles',
    description:
      'Search the last two weeks of NewsJack daily briefings for stories about a topic, artist, company or trend, and return each match with its ready-made Twitter and LinkedIn angles, posting window and a link to draft a post from it. Story text comes from external news sources.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'What to look for, e.g. "Spotify AI playlists" or "vinyl pressing".',
        },
        platform: {
          type: 'string',
          enum: ['twitter', 'linkedin'],
          description: 'Only return angles for this platform. Omit for both.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_RESULTS,
          description: `How many stories to return. Default ${DEFAULT_RESULTS}.`,
        },
      },
      required: ['query'],
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
    execute: async (input: ToolInput, { signal }) => {
      const query = optionalString(input.query) ?? ''
      const briefings = await fetchBriefings(fetcher, { limit: DEFAULT_SEARCH_WINDOW }, signal)
      const matches = searchAngles(briefings, query, {
        platform: optionalPlatform(input.platform),
        limit: optionalInteger(input.limit),
      })
      return {
        query,
        searched: {
          briefings: briefings.length,
          from: briefings.at(-1)?.date,
          to: briefings[0]?.date,
        },
        matches,
      }
    },
  }
}
