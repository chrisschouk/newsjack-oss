import type { SupabaseClient } from '@supabase/supabase-js'

export type StoryInsertRow = Record<string, unknown>

/**
 * Persist a batch of Story rows, retrying individually only when another
 * writer won a URL race.
 *
 * `stories_user_url_unique` means one owned Story per external URL, and it is
 * the index that decides concurrent inserts: the RSS scan runs every five
 * minutes, the community lane four times a day, and Story Intake whenever a
 * person captures an article, all against the same table. A batch that hits
 * the index is not a fault, it is the invariant working. What matters is that
 * the rows nobody else holds still land, so on a 23505 the batch is retried
 * one row at a time and only the losers are dropped.
 *
 * Shared by the scan and the community route so that both lanes tolerate the
 * race the same way. Until 6 Sep 2026 the community route inserted with no
 * tolerance at all, and of the four scheduled runs the production log held
 * that day, three had returned 500 on the same URL.
 */
export async function insertStories(
  supabase: SupabaseClient,
  rows: StoryInsertRow[],
  label: string
): Promise<number> {
  if (rows.length === 0) return 0
  const first = await supabase.from('stories').insert(rows)
  if (!first.error) return rows.length
  if (first.error.code !== '23505') {
    console.error(`Insert failed for ${label}:`, first.error)
    return 0
  }

  let inserted = 0
  for (const row of rows) {
    const { error } = await supabase.from('stories').insert(row)
    if (!error) inserted += 1
    else if (error.code !== '23505') console.error(`Insert failed for ${label}:`, error)
  }
  return inserted
}
