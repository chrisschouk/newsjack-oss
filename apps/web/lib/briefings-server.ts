/**
 * Server-side briefings loader.
 *
 * Reads from the Supabase `briefings` table populated by /api/cron/briefings/refresh.
 * Falls back to the seed list in briefings-data.ts when Supabase is unreachable
 * or has no rows yet (e.g. local dev, or before the first cron run).
 *
 * Used by /briefings + /briefings/[date] for ISR rebuilds.
 */

import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { briefings as seedBriefings, type Briefing, type BriefingStory } from './briefings-data'

type DbBriefingRow = {
  date: string
  headline: string
  intro: string
  stories: Array<Omit<BriefingStory, 'angles'> & { angles?: BriefingStory['angles'] }>
  story_count: number
  min_relevance_score: number
}

function getReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url) return null
  const key = serviceKey || anon
  if (!key) return null

  return createClient<Database>(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (fetchUrl, opts) => fetch(fetchUrl, { ...opts, signal: AbortSignal.timeout(3000) }),
    },
  })
}

function rowToBriefing(row: DbBriefingRow): Briefing {
  return {
    date: row.date,
    headline: row.headline,
    intro: row.intro,
    stories: row.stories.map((s) => ({
      ...s,
      urgency: (['critical', 'high', 'medium', 'low'] as const).includes(s.urgency as never)
        ? (s.urgency as Briefing['stories'][number]['urgency'])
        : 'medium',
      angles: Array.isArray(s.angles) ? s.angles : [],
    })),
  }
}

function mergeWithSeed(dbBriefings: Briefing[]): Briefing[] {
  const seenDates = new Set(dbBriefings.map((b) => b.date))
  const seedExtras = seedBriefings.filter((s) => !seenDates.has(s.date))
  return [...dbBriefings, ...seedExtras].sort((a, b) => (a.date > b.date ? -1 : 1))
}

export async function listAllBriefings(): Promise<Briefing[]> {
  const supabase = getReadClient()
  if (!supabase) return seedBriefings.slice().sort((a, b) => (a.date > b.date ? -1 : 1))

  const { data, error } = await supabase
    .from('briefings')
    .select('date,headline,intro,stories,story_count,min_relevance_score')
    .order('date', { ascending: false })
    .limit(365)

  if (error || !data) {
    console.warn('[briefings] Supabase fetch failed, using seed', error?.message)
    return seedBriefings.slice().sort((a, b) => (a.date > b.date ? -1 : 1))
  }

  return mergeWithSeed((data as DbBriefingRow[]).map(rowToBriefing))
}

/**
 * One day's briefing, or undefined when there is none. Throws when the database
 * cannot say, which the send cron must not mistake for "no briefing today".
 */
export async function loadBriefing(date: string): Promise<Briefing | undefined> {
  const supabase = getReadClient()
  if (supabase) {
    const { data, error } = await supabase
      .from('briefings')
      .select('date,headline,intro,stories,story_count,min_relevance_score')
      .eq('date', date)
      .maybeSingle()
    if (error) throw new Error(`Could not read the ${date} briefing: ${error.message}`)
    if (data) return rowToBriefing(data as DbBriefingRow)
  }
  return seedBriefings.find((b) => b.date === date)
}

export async function getBriefingByDate(date: string): Promise<Briefing | undefined> {
  try {
    return await loadBriefing(date)
  } catch (error) {
    console.warn('[briefings]', error)
    return seedBriefings.find((b) => b.date === date)
  }
}
