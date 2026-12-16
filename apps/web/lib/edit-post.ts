/**
 * Hand editing — the database work behind changing a post yourself.
 *
 * Same split as `refine-post.ts`: the route is a thin HTTP adapter, this module
 * owns the read, the checks and the write. What makes it a separate module
 * rather than a branch of that one is the thing it deliberately does not do.
 *
 * ── It validates, it scores, and it never rewrites ──
 *
 * Every other path that writes `content` runs the text through
 * `enforceStyleRules`, which physically edits it: em dashes become commas,
 * banned words get swapped, spacing is normalised. That is right for model
 * output, because the model agreed to house rules and then ignored them. It is
 * wrong here. Someone who has just typed a sentence and watched the product
 * change their words has been told their judgement counts for less than a
 * regex, and on the free tier — one generation a day — hand editing is the only
 * way they have to change a post at all.
 *
 * So the rules here are the two that protect the row rather than the prose:
 * something must be there, and it must be short enough to still be workable.
 * The slop score is computed and returned for display, and it changes nothing.
 * What the user sent is what gets saved, byte for byte.
 *
 * ── It costs nothing ──
 *
 * No `claim_refine()`, no `refine_count`. Those bound model calls, and a hand
 * edit is not one. Editing your own words is free and unlimited on every tier.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { splitAttribution } from '@/lib/attribution'
import { maxCharsFor } from '@/lib/formats'
import { scoreSlop, describeSlop } from '@/lib/slop-score'
import type { SlopReport } from '@/lib/generate'

export interface EditPostParams {
  contentId: string
  content: string
}

export interface EditPostResult {
  id: string
  /** Exactly what was saved, which is exactly what was sent. */
  content: string
  /** When the row last changed, as the database recorded it. */
  updatedAt: string | null
  /** Unchanged by an edit. Returned so the caller can prove that to itself. */
  refineCount: number
  /** True once an original exists to go back to. */
  canRevert: boolean
  /** How the saved text scores. For display only; nothing acted on it. */
  slop: SlopReport
  /** False when the text was already what the row held, so nothing was written. */
  changed: boolean
}

interface ContentRow {
  id: string
  platform: string
  content: string
  original_content: string | null
  refine_count: number
}

interface SavedRow {
  id: string
  content: string
  updated_at: string | null
  refine_count: number
  original_content: string | null
}

const SELECTED_COLUMNS = 'id, content, updated_at, refine_count, original_content'

/**
 * Scores the prose the person actually wrote.
 *
 * The credit line is split off first, matching what `refine-post.ts` reports.
 * Appending a credit moves the closing sentence, which silences the
 * engagement-bait detector, so scoring the whole string would quietly flatter
 * every post that carries one.
 */
function report(text: string): SlopReport {
  const { body } = splitAttribution(text)
  const result = scoreSlop(body)
  return {
    score: result.score,
    density: Math.round(result.density * 100) / 100,
    summary: describeSlop(result),
    // Nothing in this path repairs or scrubs anything. The fields exist so the
    // shape matches every other slop report the client already knows how to render.
    repaired: false,
    scrubbed: false,
    stillDirty: result.score >= 3,
  }
}

async function loadOwnedPost(
  supabase: SupabaseClient,
  userId: string,
  contentId: string
): Promise<ContentRow> {
  const { data, error } = await supabase
    .from('generated_content')
    .select('id, platform, content, original_content, refine_count')
    .eq('id', contentId)
    // Scoped by user_id as well as id, the same way refine-post.ts does it. RLS
    // should already prevent this; an edit rewrites a row in place and defence
    // in depth is cheap here.
    .eq('user_id', userId)
    .single()

  if (error || !data) throw new EditNotFoundError()
  return data as ContentRow
}

/**
 * Rejects text that would break the row, and nothing else.
 *
 * Emptiness is checked on a trimmed copy while the untrimmed original is what
 * gets saved: a post of three spaces is nothing, but if someone deliberately
 * left a trailing newline that is their line break to keep.
 */
function assertSaveable(content: string, platform: string): void {
  if (content.trim().length === 0) {
    throw new EditInputError('A post needs some text in it.')
  }

  const maxChars = maxCharsFor(platform)
  if (content.length > maxChars) {
    throw new EditInputError(
      `That is ${content.length} characters and the limit is ${maxChars}. Cut it down and it will save.`
    )
  }
}

function toResult(row: SavedRow, changed: boolean): EditPostResult {
  return {
    id: row.id,
    content: row.content,
    updatedAt: row.updated_at,
    refineCount: row.refine_count,
    canRevert: Boolean(row.original_content),
    slop: report(row.content),
    changed,
  }
}

/**
 * Saves a hand-written version of a post.
 *
 * Last write wins, deliberately. A textarea is a document, not a transaction,
 * and the compare-and-swap `refinePost` uses exists because a refine reads a
 * count, waits seconds for a model, then writes it back. Nothing here waits on
 * anything, so the only race is two of the user's own tabs, and the answer they
 * expect in that case is the words they just typed.
 */
export async function editPost(
  supabase: SupabaseClient,
  userId: string,
  params: EditPostParams
): Promise<EditPostResult> {
  const post = await loadOwnedPost(supabase, userId, params.contentId)
  assertSaveable(params.content, post.platform)

  if (params.content === post.content) {
    // Blur fires every time focus leaves the box, most often with nothing
    // changed. Writing anyway would stamp updated_at and, worse, capture an
    // original_content on a post nobody has edited, which would light up
    // "Back to the original" with nothing behind it.
    return toResult(
      {
        id: post.id,
        content: post.content,
        updated_at: null,
        refine_count: post.refine_count,
        original_content: post.original_content,
      },
      false
    )
  }

  const { data: saved, error } = await supabase
    .from('generated_content')
    .update({
      content: params.content,
      // Captured once, on the first change of any kind. Same rule the refine
      // path follows, and for the same reason: "Back to the original" has to
      // mean the post as it was generated, not as it was one keystroke ago.
      original_content: post.original_content ?? post.content,
    })
    .eq('id', post.id)
    .eq('user_id', userId)
    .select(SELECTED_COLUMNS)
    .single()

  if (error || !saved) {
    console.error(`[edit] failed to save ${post.id} for ${userId}:`, error)
    throw new EditInputError('Could not save your changes. Try again.')
  }

  return toResult(saved as SavedRow, true)
}

/** Thrown when the request cannot be acted on. The caller maps it to 400. */
export class EditInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EditInputError'
  }
}

/** Thrown when the post does not exist, or is not the caller's. Maps to 404. */
export class EditNotFoundError extends Error {
  constructor() {
    super('Post not found')
    this.name = 'EditNotFoundError'
  }
}
