/**
 * Learning from the writer's own edits.
 *
 * A hand edit or a refine keeps the first draft in `original_content` and the
 * version the writer settled on in `content`. Each pair is a record of what
 * this person changes in Newsjack's drafts: the lines they cut, the words they
 * swap, how plain they make it. A banned-word list cannot hold that; a couple
 * of their own before-and-after pairs can.
 *
 * The pairs go into the system prompt as examples of style only. They are
 * about other stories, so the prompt says plainly that their facts must not be
 * reused.
 *
 * Off unless NEWSJACK_LEARN_FROM_EDITS=1: it adds a query and up to ~1.4k
 * characters of prompt per generation for writers who have edited.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { splitAttribution } from '@/lib/attribution'

export interface EditExample {
  before: string
  after: string
}

/** Two pairs is enough to show a habit without crowding out the brief. */
const MAX_EXAMPLES = 2
/** Recent rows to look through for pairs that changed enough to teach anything. */
const CANDIDATE_ROWS = 8
/** Per side, so one long newsletter cannot swamp the prompt. */
const MAX_SIDE_CHARS = 700

export function learnFromEditsEnabled(): boolean {
  return process.env.NEWSJACK_LEARN_FROM_EDITS === '1'
}

function clip(text: string): string {
  const body = splitAttribution(text).body.trim()
  return body.length <= MAX_SIDE_CHARS ? body : `${body.slice(0, MAX_SIDE_CHARS).trimEnd()}…`
}

/** Words added or removed, as a share of the longer side. */
function changeRatio(before: string, after: string): number {
  const count = (text: string) => {
    const counts = new Map<string, number>()
    for (const word of text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []) {
      counts.set(word, (counts.get(word) ?? 0) + 1)
    }
    return counts
  }
  const a = count(before)
  const b = count(after)
  let differing = 0
  for (const word of new Set([...a.keys(), ...b.keys()])) {
    differing += Math.abs((a.get(word) ?? 0) - (b.get(word) ?? 0))
  }
  const longer = Math.max(
    [...a.values()].reduce((sum, n) => sum + n, 0),
    [...b.values()].reduce((sum, n) => sum + n, 0)
  )
  return longer === 0 ? 0 : differing / longer
}

/** A pair teaches something only when the writer changed a real share of it. */
const MIN_CHANGE_RATIO = 0.1

interface EditedRow {
  platform: string
  content: string
  original_content: string
}

/**
 * Pick the pairs worth showing: changed enough to matter, same platform first.
 * Pure, so the selection rules are testable without a database.
 */
export function selectEditExamples(rows: readonly EditedRow[], platform: string): EditExample[] {
  const usable = rows
    .map((row) => ({
      platform: row.platform,
      before: clip(row.original_content),
      after: clip(row.content),
    }))
    .filter((row) => row.after && changeRatio(row.before, row.after) >= MIN_CHANGE_RATIO)
  const samePlatformFirst = [
    ...usable.filter((row) => row.platform === platform),
    ...usable.filter((row) => row.platform !== platform),
  ]
  return samePlatformFirst.slice(0, MAX_EXAMPLES).map(({ before, after }) => ({ before, after }))
}

/**
 * The writer's most recent useful pairs. Never throws: a failed lookup means
 * the generation runs without examples, as it did before this existed.
 */
export async function loadEditExamples(
  supabase: SupabaseClient,
  userId: string,
  platform: string
): Promise<EditExample[]> {
  if (!learnFromEditsEnabled()) return []
  try {
    const { data, error } = await supabase
      .from('generated_content')
      .select('platform, content, original_content')
      .eq('user_id', userId)
      .not('original_content', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(CANDIDATE_ROWS)
    if (error || !Array.isArray(data)) return []
    return selectEditExamples(data as EditedRow[], platform)
  } catch (error) {
    console.error(`[edit-examples] lookup failed for ${userId}, generating without:`, error)
    return []
  }
}

/** The system-prompt block, or an empty string when there is nothing to show. */
export function formatEditExamples(examples: readonly EditExample[]): string {
  if (examples.length === 0) return ''
  const pairs = examples
    .map(
      (example, i) =>
        `Example ${i + 1}\nDraft Newsjack wrote:\n"""\n${example.before}\n"""\nWhat the writer kept:\n"""\n${example.after}\n"""`
    )
    .join('\n\n')
  return `How this writer edits Newsjack's drafts. Each pair shows a draft and the version they settled on. Write the way the kept versions read: notice what they cut, what they made plainer and what they never keep. These posts are about other stories, so never reuse their facts, names or numbers.\n\n${pairs}`
}
