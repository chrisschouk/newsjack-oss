/**
 * Live proof for the public pages: what the scanner actually read in the last
 * 24 hours, counted from the `stories` table.
 *
 * Stories are stored once per watching user, so the same article can appear
 * several times. The count is of distinct article URLs, which is the number a
 * visitor would mean by "stories read". Returns null when the database is not
 * configured or the read fails, and the page then prints nothing rather than a
 * guess. Pages that call this set `revalidate`, so it runs about once an hour.
 */

import { createClient } from '@supabase/supabase-js'

export interface PublicStats {
  storiesLast24h: number
  sourcesLast24h: number
  measuredAt: string
}

interface StoryRow {
  url: string | null
  source_name: string | null
}

/** Pure: the distinct-URL and distinct-source counts for a set of rows. */
export function summariseStories(rows: StoryRow[], measuredAt: Date): PublicStats | null {
  const urls = new Set<string>()
  const sources = new Set<string>()
  for (const row of rows) {
    if (row.url) urls.add(row.url)
    if (row.source_name) sources.add(row.source_name)
  }
  if (urls.size === 0) return null
  return {
    storiesLast24h: urls.size,
    sourcesLast24h: sources.size,
    measuredAt: measuredAt.toISOString(),
  }
}

const ROW_CAP = 5000

export async function getPublicStats(now = new Date()): Promise<PublicStats | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(3000) }),
      },
    })
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()
    const { data, error } = await supabase
      .from('stories')
      .select('url, source_name')
      .gte('detected_at', since)
      .limit(ROW_CAP)
    if (error || !data) return null
    return summariseStories(data as StoryRow[], now)
  } catch {
    return null
  }
}
