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
 * carried it breaks ties between equal scores: the model scores most music
 * stories 0.85, so without a tie-break the order was arbitrary.
 */

import type { Json } from '@/lib/database.types'
import { isDeathOrTragedy } from '@/lib/briefings/sensitive'
import { headlineStems, sameStory } from '@/lib/briefings/same-story'

export interface SelectableStory {
  url: string | null
  title: string | null
  metadata: Json | null
  relevance_score?: number | null
}

type Eligible<T> = T & { url: string; title: string }

interface Cluster<T> {
  lead: Eligible<T>
  stems: Set<string>
  coverage: number
}

export function industryFor(metadata: Json | null): string {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return 'music'
  return typeof metadata.industry === 'string' ? metadata.industry : 'music'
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
    if (match) match.coverage += 1
    else clusters.push({ lead: row, stems, coverage: 1 })
  }
  return clusters
}

/** Higher score first, then wider coverage; otherwise the order given. */
function byScoreThenCoverage<T extends SelectableStory>(a: Cluster<T>, b: Cluster<T>): number {
  const scoreGap = (b.lead.relevance_score ?? 0) - (a.lead.relevance_score ?? 0)
  return scoreGap !== 0 ? scoreGap : b.coverage - a.coverage
}

/** Up to `limit` distinct stories, music first, each group ranked by score then coverage. */
export function selectBriefingStories<T extends SelectableStory>(
  rows: T[],
  limit: number
): Array<Eligible<T>> {
  const ranked = clusterStories(eligibleRows(rows)).sort(byScoreThenCoverage)
  const music = ranked.filter((cluster) => industryFor(cluster.lead.metadata) === 'music')
  const other = ranked.filter((cluster) => industryFor(cluster.lead.metadata) !== 'music')
  return [...music, ...other].slice(0, limit).map((cluster) => cluster.lead)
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
