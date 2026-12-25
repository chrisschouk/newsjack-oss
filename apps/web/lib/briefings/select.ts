/**
 * Which stories make the public briefing.
 *
 * The briefing is published as "Music industry news, <date>", and its index
 * page is the one indexable page that ranks for that phrase. Ordering purely by
 * relevance let tech and politics stories from the other industries' feeds
 * lead it: the 7 November 2026 briefing carried an FAA floppy-disk story and a
 * DOJ task force under a music-industry headline. Music stories now go first;
 * another industry's story appears only when there are not enough music
 * stories above the quality floor to fill the briefing.
 *
 * Each piece of news appears once. Rewrites of the same story from other
 * feeds fold into the first copy (see same-story.ts), and how many feeds
 * carried it breaks ties between equal scores, then the newer story wins: the
 * model reuses a handful of scores, so most days several stories tie.
 *
 * A story from the last few briefings comes after everything new.
 *
 * The briefing is public, so one reader's settings must not steer it. Keyword
 * boosts are taken back off, and scores judged against a reader's own focus
 * only fill the places that unfocused scores leave empty.
 */

import type { Json } from '@/lib/database.types'
import { isDeathOrTragedy } from '@/lib/briefings/sensitive'
import { headlineStems, sameStory } from '@/lib/briefings/same-story'
import { usefulSummary } from '@/lib/summary'

export interface SelectableStory {
  url: string | null
  title: string | null
  summary?: string | null
  metadata: Json | null
  relevance_score?: number | null
  detected_at?: string | null
}

type Eligible<T> = T & { url: string; title: string }

interface Cluster<T> {
  lead: Eligible<T>
  stems: Set<string>
  coverage: number
  /** The lead's own summary, or the first useful one from another feed's copy. */
  blurb: string
}

/** The publisher an aggregator named, else the feed the story came from. */
export function sourceFor(metadata: Json | null, feedName: string | null): string {
  const publisher = metadataValue(metadata, 'publisher')
  return typeof publisher === 'string' ? publisher : (feedName ?? 'unknown')
}

export function industryFor(metadata: Json | null): string {
  const industry = metadataValue(metadata, 'industry')
  return typeof industry === 'string' ? industry : 'music'
}

/**
 * The score without any reader's keyword boost.
 *
 * `relevance_score` includes a 0.15 boost when a story matches its owner's
 * keywords. That is right for their own feed and wrong for a shared briefing,
 * so the scan keeps the unboosted score in `metadata.base_relevance` whenever
 * a boost was applied.
 */
function publicScore(row: SelectableStory): number {
  const base = metadataValue(row.metadata, 'base_relevance')
  return typeof base === 'number' ? base : (row.relevance_score ?? 0)
}

function metadataValue(metadata: Json | null, key: string): Json | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return undefined
  return metadata[key]
}

/** Scored against one reader's focus text, so the number is theirs alone. */
function isFocused(row: SelectableStory): boolean {
  return metadataValue(row.metadata, 'focused') === true
}

/** Unfocused scores before focused ones, so a story leads with its public copy. */
function byAudience(a: SelectableStory, b: SelectableStory): number {
  return Number(isFocused(a)) - Number(isFocused(b))
}

/** Rows carrying their public score, best first, with those under `floor` gone. */
export function publiclyScored<T extends SelectableStory>(rows: T[], floor: number): T[] {
  return rows
    .map((row) => ({ ...row, relevance_score: publicScore(row) }))
    .filter((row) => row.relevance_score >= floor)
    .sort((a, b) => byAudience(a, b) || b.relevance_score - a.relevance_score)
}

/** Distinct rows with a url and title, first copy of each url kept, deaths and tragedies left out. */
function eligibleRows<T extends SelectableStory>(rows: T[]): Array<Eligible<T>> {
  const seen = new Set<string>()
  const eligible: Array<Eligible<T>> = []
  for (const row of rows) {
    if (!row.url || !row.title || seen.has(row.url)) continue
    seen.add(row.url)
    if (isDeathOrTragedy(row.title)) continue
    eligible.push(row as Eligible<T>)
  }
  return eligible
}

/** One cluster per piece of news, each led by its first row in the order given. */
function clusterStories<T extends SelectableStory>(rows: Array<Eligible<T>>): Array<Cluster<T>> {
  const clusters: Array<Cluster<T>> = []
  for (const row of rows) {
    const stems = headlineStems(row.title)
    const match = clusters.find((cluster) => sameStory(cluster.stems, stems))
    const blurb = usefulSummary(row.title, row.summary ?? '')
    if (match) {
      match.coverage += 1
      match.blurb ||= blurb
    } else clusters.push({ lead: row, stems, coverage: 1, blurb })
  }
  return clusters
}

function detectedTime(row: SelectableStory): number {
  return Date.parse(row.detected_at ?? '') || 0
}

/** Public scores first, then higher score, wider coverage, a real summary and newer. */
function byNewsValue<T extends SelectableStory>(a: Cluster<T>, b: Cluster<T>): number {
  return (
    byAudience(a.lead, b.lead) ||
    (b.lead.relevance_score ?? 0) - (a.lead.relevance_score ?? 0) ||
    b.coverage - a.coverage ||
    Number(b.blurb !== '') - Number(a.blurb !== '') ||
    detectedTime(b.lead) - detectedTime(a.lead)
  )
}

/** The clusters no recent briefing has carried, then the ones it has. */
function newsFirst<T>(clusters: Array<Cluster<T>>, recentTitles: string[]): Array<Cluster<T>> {
  const recent = recentTitles.map(headlineStems)
  const repeats = new Set(
    clusters.filter((cluster) => recent.some((stems) => sameStory(cluster.stems, stems)))
  )
  return [...clusters.filter((cluster) => !repeats.has(cluster)), ...repeats]
}

/** Up to `limit` distinct stories, music first, each group ranked by byNewsValue. */
export function selectBriefingStories<T extends SelectableStory>(
  rows: T[],
  limit: number,
  recentTitles: string[] = []
): Array<Eligible<T>> {
  const ranked = clusterStories(eligibleRows(rows)).sort(byNewsValue)
  const music = ranked.filter((cluster) => industryFor(cluster.lead.metadata) === 'music')
  const other = ranked.filter((cluster) => industryFor(cluster.lead.metadata) !== 'music')
  return [...newsFirst(music, recentTitles), ...newsFirst(other, recentTitles)]
    .slice(0, limit)
    .map((cluster) => ({ ...cluster.lead, summary: cluster.blurb }))
}

/**
 * How many stories above the quality floor a day needs before a briefing is
 * built. Five on the hosted site, where one briefing serves everyone. A
 * one-person install can set BRIEFING_MIN_STORIES=1 so a quiet day still sends
 * the one story worth reading. Clamped to 1..maxStories.
 */
export function briefingMinStories(
  maxStories: number,
  env: Record<string, string | undefined> = process.env
): number {
  const parsed = Number.parseInt(env.BRIEFING_MIN_STORIES ?? '', 10)
  if (!Number.isFinite(parsed)) return maxStories
  return Math.min(Math.max(parsed, 1), maxStories)
}
