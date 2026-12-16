/**
 * Story-feed filters: the options, and the URL they live in.
 *
 * Sort, minimum relevance, timeframe and industry selection were all `useState`
 * inside the page, so a filtered view could not be linked, shared or returned
 * to. Reload the page and you were back on the defaults. The Post Library
 * already keeps its filters in search params; this is the same idea, and the
 * pure half sits here so it can be tested without rendering the page.
 *
 * One option changed on the way. The timeframe ladder offered `2026`, which
 * resolved to everything since 1 January 2026. It reads as a year while every
 * other option is relative, and next January it would quietly mean "the last
 * two years" under a label saying otherwise. It is now `30d`, which is the
 * span that was missing between a week and all time, and is what the content
 * library already offers.
 */

export type StorySort = 'relevance' | 'recent'
export type StoryTimeframe = 'all' | '24h' | '3d' | '7d' | '30d'

export interface StoryFilters {
  sort: StorySort
  timeframe: StoryTimeframe
  /** 0 to 1. The scorer stores relevance as a fraction. */
  minRelevance: number
  /**
   * Empty means every industry the account follows, resolved when the page
   * loads them. It is not the same as "none", which would show nothing, and it
   * is why the default serialises to no query parameter at all.
   */
  industries: string[]
}

export const SORT_OPTIONS: { value: StorySort; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'recent', label: 'Most recent' },
]

export const TIMEFRAME_OPTIONS: { value: StoryTimeframe; label: string }[] = [
  { value: '24h', label: '24h' },
  { value: '3d', label: '3 days' },
  { value: '7d', label: 'Week' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All' },
]

export const RELEVANCE_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'All' },
  { value: 0.4, label: 'Medium+' },
  { value: 0.7, label: 'High only' },
]

export const DEFAULT_STORY_FILTERS: StoryFilters = {
  sort: 'relevance',
  timeframe: '7d',
  minRelevance: 0,
  industries: [],
}

/** Days behind now for each timeframe. `all` is absent on purpose. */
const TIMEFRAME_DAYS: Partial<Record<StoryTimeframe, number>> = {
  '24h': 1,
  '3d': 3,
  '7d': 7,
  '30d': 30,
}

/** The ISO cutoff for a timeframe, or null for "all time". */
export function sinceIso(timeframe: StoryTimeframe, now: Date = new Date()): string | null {
  const days = TIMEFRAME_DAYS[timeframe]
  if (!days) return null
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
}

function oneOf<T extends string>(
  value: string | null,
  allowed: readonly { value: T }[],
  fallback: T
): T {
  return allowed.some((a) => a.value === value) ? (value as T) : fallback
}

/**
 * Reads the filters out of the URL. Anything unrecognised falls back to the
 * default rather than erroring, so a stale or hand-edited link degrades to the
 * normal feed instead of a broken page.
 */
export function parseStoryFilters(params: URLSearchParams): StoryFilters {
  const relevance = Number(params.get('min'))
  const known = RELEVANCE_OPTIONS.some((o) => o.value === relevance)

  return {
    sort: oneOf(params.get('sort'), SORT_OPTIONS, DEFAULT_STORY_FILTERS.sort),
    timeframe: oneOf(params.get('when'), TIMEFRAME_OPTIONS, DEFAULT_STORY_FILTERS.timeframe),
    minRelevance: known ? relevance : DEFAULT_STORY_FILTERS.minRelevance,
    industries: (params.get('industries') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  }
}

/**
 * Serialises filters back to a query string. Defaults are left out so an
 * unfiltered feed has a clean URL, and so the "clear" affordance has something
 * unambiguous to compare against.
 */
export function storyFiltersToQuery(filters: StoryFilters): string {
  const params = new URLSearchParams()
  if (filters.sort !== DEFAULT_STORY_FILTERS.sort) params.set('sort', filters.sort)
  if (filters.timeframe !== DEFAULT_STORY_FILTERS.timeframe) params.set('when', filters.timeframe)
  if (filters.minRelevance !== DEFAULT_STORY_FILTERS.minRelevance) {
    params.set('min', String(filters.minRelevance))
  }
  if (filters.industries.length > 0) params.set('industries', filters.industries.join(','))

  const query = params.toString()
  return query ? `?${query}` : ''
}

/** True when nothing is filtered, so the "clear" affordance can stay hidden. */
export function isDefaultStoryFilters(filters: StoryFilters): boolean {
  return (
    filters.sort === DEFAULT_STORY_FILTERS.sort &&
    filters.timeframe === DEFAULT_STORY_FILTERS.timeframe &&
    filters.minRelevance === DEFAULT_STORY_FILTERS.minRelevance &&
    filters.industries.length === 0
  )
}

/**
 * Which industries to actually query for.
 *
 * An empty selection means "everything I follow", not "nothing". Resolving it
 * here keeps that rule in one place: the page holds the empty list, the query
 * gets the account's own set.
 */
export function industriesToQuery(selected: string[], active: string[]): string[] {
  return selected.length > 0 ? selected : active
}
