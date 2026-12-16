/**
 * Content-library filtering — parsing, query maths and grouping.
 *
 * Kept as pure functions so the server component can filter in the database
 * (the library paginates at 50, so filtering the loaded page in the browser
 * would quietly lie about what matched) while the filter bar stays a thin
 * client component that only pushes search params.
 */

import type { PostStatus } from '@/lib/domain/post-lifecycle'

export type PlatformFilter = 'all' | 'twitter' | 'linkedin' | 'newsletter' | 'instagram'
export type WhenFilter = 'all' | '24h' | '7d' | '30d'

/**
 * The status filter reads the `status` column, not the `is_published` boolean.
 *
 * The boolean has two values and the lifecycle has six, so a post the scheduler
 * moved to `ready` — due, waiting for a person to approve it — was indistinguishable
 * from a draft written three weeks ago. Every value here is a lifecycle status
 * except `waiting`, which is `ready` said from the reader's side.
 */
export type StatusFilter = 'all' | 'waiting' | 'scheduled' | 'draft' | 'posted' | 'failed'

export interface ContentFilters {
  platform: PlatformFilter
  when: WhenFilter
  status: StatusFilter
  q: string
  page: number
}

export const PLATFORM_FILTERS: { value: PlatformFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'twitter', label: 'Twitter / X' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'newsletter', label: 'Newsletter' },
]

export const WHEN_FILTERS: { value: WhenFilter; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
]

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'waiting', label: 'Waiting for you' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'draft', label: 'Draft' },
  { value: 'posted', label: 'Posted' },
  { value: 'failed', label: 'Failed' },
]

/** Which lifecycle status a filter value selects. */
export const STATUS_FILTER_COLUMN: Record<Exclude<StatusFilter, 'all'>, PostStatus> = {
  waiting: 'ready',
  scheduled: 'scheduled',
  draft: 'draft',
  posted: 'posted',
  failed: 'failed',
}

/**
 * Values this filter used to take, kept working.
 *
 * `?status=published` is in the wild: it is what the bar wrote for months, so
 * it sits in browser history, bookmarks and anything anyone has shared. It
 * meant `is_published`, and the status that now means is `posted`.
 */
const STATUS_ALIASES: Record<string, StatusFilter> = {
  published: 'posted',
  unpublished: 'draft',
  ready: 'waiting',
}

export const DEFAULT_FILTERS: ContentFilters = {
  platform: 'all',
  when: 'all',
  status: 'all',
  q: '',
  page: 1,
}

/** Longest search term we will send. Long enough for a phrase, short enough to bound the scan. */
export const SEARCH_MAX_LENGTH = 100

function oneOf<T extends string>(
  value: string | undefined,
  allowed: readonly { value: T }[],
  fallback: T
): T {
  return allowed.some((a) => a.value === value) ? (value as T) : fallback
}

/**
 * Reads the filters out of the URL. Unknown values fall back to the default
 * rather than erroring, so a stale or hand-edited link degrades to the full
 * library instead of a broken page.
 */
export function parseContentFilters(
  searchParams: Record<string, string | string[] | undefined>
): ContentFilters {
  const first = (key: string): string | undefined => {
    const raw = searchParams[key]
    return Array.isArray(raw) ? raw[0] : raw
  }

  const page = Number(first('page'))

  return {
    platform: oneOf(first('platform'), PLATFORM_FILTERS, 'all'),
    when: oneOf(first('when'), WHEN_FILTERS, 'all'),
    status: parseStatus(first('status')),
    q: (first('q') ?? '').trim().slice(0, SEARCH_MAX_LENGTH),
    page: Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1,
  }
}

/** Resolves the status param, honouring the values the filter used to take. */
function parseStatus(raw: string | undefined): StatusFilter {
  const aliased = raw ? (STATUS_ALIASES[raw] ?? raw) : raw
  return oneOf(aliased, STATUS_FILTERS, 'all')
}

/**
 * Which timestamp the library sorts and groups by.
 *
 * Everywhere else the answer is when a post was written, newest first, because
 * the library is a record of what you have made. Filter to the posts that are
 * going out and the question changes to what happens next, so those sort by
 * when they are due, soonest first. Sorting a queue by its authoring date puts
 * a post due in an hour below one due next week.
 */
export function timeline(status: StatusFilter): {
  column: 'created_at' | 'scheduled_for'
  ascending: boolean
} {
  const pending = status === 'scheduled' || status === 'waiting'
  return pending
    ? { column: 'scheduled_for', ascending: true }
    : { column: 'created_at', ascending: false }
}

/** The ISO cutoff for a timeframe, or null for "all time". */
export function sinceIso(when: WhenFilter, now: Date = new Date()): string | null {
  const days: Partial<Record<WhenFilter, number>> = { '24h': 1, '7d': 7, '30d': 30 }
  const span = days[when]
  if (!span) return null
  return new Date(now.getTime() - span * 24 * 60 * 60 * 1000).toISOString()
}

/**
 * Makes a search term safe to drop inside a PostgREST `ilike` pattern.
 *
 * Two separate hazards: `%` and `_` are LIKE wildcards that would silently
 * widen the search, and a comma terminates a PostgREST filter value, which
 * would corrupt the query rather than just the results.
 */
export function escapeLikeTerm(raw: string): string {
  return raw
    .slice(0, SEARCH_MAX_LENGTH)
    .replace(/[\\%_]/g, (c) => `\\${c}`)
    .replace(/[,()]/g, ' ')
    .trim()
}

/** True when nothing is filtered, so the "clear" affordance can stay hidden. */
export function isDefaultFilters(filters: ContentFilters): boolean {
  return (
    filters.platform === 'all' &&
    filters.when === 'all' &&
    filters.status === 'all' &&
    filters.q === ''
  )
}

function setChanged(
  params: URLSearchParams,
  key: string,
  value: string | undefined,
  defaultValue: string
): void {
  if (value && value !== defaultValue) params.set(key, value)
}

function setPage(params: URLSearchParams, page: number | undefined): void {
  if (page && page > 1) params.set('page', String(page))
}

/**
 * Serialises filters back into a query string for pagination links. Defaults
 * and page 1 are left out so a plain library URL stays clean.
 */
export function filtersToQuery(filters: Partial<ContentFilters>): string {
  const params = new URLSearchParams()
  setChanged(params, 'platform', filters.platform, 'all')
  setChanged(params, 'when', filters.when, 'all')
  setChanged(params, 'status', filters.status, 'all')
  setChanged(params, 'q', filters.q, '')
  setPage(params, filters.page)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export interface DayGroup<T> {
  /** Stable key: the yyyy-mm-dd the items fall on. */
  key: string
  label: string
  items: T[]
}

/**
 * Groups posts under day headings so the library reads as a timeline rather
 * than one unbroken scroll.
 *
 * Days are resolved in Europe/London rather than the server's zone: the app is
 * UK-facing and these pages render in whichever region Vercel picks, so without
 * a fixed zone "Today" would drift depending on where the request landed.
 *
 * `dateOf` picks which timestamp groups a row, because a queue of scheduled
 * posts wants its headings to read as due dates rather than authoring dates. A
 * row whose chosen timestamp is null groups under "Undated" rather than being
 * dropped, so filtering can never quietly lose a post.
 */
export function groupByDay<T extends { created_at: string }>(
  items: T[],
  now: Date = new Date(),
  dateOf: (item: T) => string | null = (item) => item.created_at
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  const byKey = new Map<string, DayGroup<T>>()

  const today = dayKey(now)
  const yesterday = dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  // The library was a record of what you had written, so every heading was in
  // the past. A due queue runs the other way and needs the near future named
  // too, or a post due tomorrow gets a full date and reads as far off.
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000))

  for (const item of items) {
    const raw = dateOf(item)
    const date = new Date(raw ?? '')
    const key = !raw || Number.isNaN(date.getTime()) ? 'unknown' : dayKey(date)
    let group = byKey.get(key)
    if (!group) {
      group = { key, label: dayLabel(key, date, { today, yesterday, tomorrow }, now), items: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
  }

  return groups
}

const LONDON = 'Europe/London'

/** yyyy-mm-dd for a date, as seen in London. */
function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LONDON,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

interface NamedDays {
  today: string
  yesterday: string
  tomorrow: string
}

function dayLabel(key: string, date: Date, days: NamedDays, now: Date): string {
  if (key === 'unknown') return 'Undated'
  if (key === days.today) return 'Today'
  if (key === days.yesterday) return 'Yesterday'
  if (key === days.tomorrow) return 'Tomorrow'

  const sameYear = key.slice(0, 4) === dayKey(now).slice(0, 4)
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON,
    weekday: sameYear ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
  }).format(date)
}
