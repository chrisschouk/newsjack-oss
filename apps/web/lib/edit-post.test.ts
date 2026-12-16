/**
 * Tests for hand editing.
 *
 * Through the interface: call editPost with a stubbed Supabase and assert on
 * what comes back and, more to the point, on what was written. Half of these
 * exist to pin down things the module must *not* do — rewrite the text, spend a
 * refine, or overwrite the original.
 */

import { describe, it, expect, vi } from 'vitest'
import { editPost, EditInputError, EditNotFoundError } from './edit-post'
import { MAX_REFINES_PER_POST } from './refine'
import { enforceStyleRules } from './voice'
import { maxCharsFor } from './formats'
import type { SupabaseClient } from '@supabase/supabase-js'

const POST_ID = '11111111-1111-4111-8111-111111111111'
const GENERATED = 'Spotify cut the podcast team this morning. Pitch the orphaned shows on Monday.'
const SAVED_AT = '2026-08-31T09:15:00.000Z'

interface Harness {
  supabase: SupabaseClient
  updates: Record<string, unknown>[]
  rpcCalls: string[]
}

function mockSupabase(overrides?: {
  post?: Record<string, unknown> | null
  saveError?: { message: string } | null
}): Harness {
  const {
    post = {
      id: POST_ID,
      platform: 'linkedin',
      content: GENERATED,
      original_content: null,
      refine_count: 0,
    },
    saveError = null,
  } = overrides ?? {}

  const updates: Record<string, unknown>[] = []
  const rpcCalls: string[] = []

  /** Chainable and awaitable, so `.eq().eq()` works for reads and for writes. */
  function chain(result: unknown) {
    const obj: Record<string, unknown> = {}
    obj.select = () => obj
    obj.eq = () => obj
    obj.single = async () => result
    obj.maybeSingle = async () => result
    obj.update = (payload: Record<string, unknown>) => {
      updates.push(payload)
      // The real write ends .eq(id).eq(user_id).select(...).single(), and the
      // database stamps updated_at through a trigger rather than the payload.
      const saved = {
        data: saveError
          ? null
          : {
              id: POST_ID,
              content: payload.content,
              updated_at: SAVED_AT,
              refine_count: post?.refine_count ?? 0,
              original_content: payload.original_content,
            },
        error: saveError,
      }
      const writeChain: Record<string, unknown> = {}
      writeChain.eq = () => writeChain
      writeChain.select = () => writeChain
      writeChain.single = async () => saved
      return writeChain
    }
    return obj
  }

  const supabase = {
    rpc: vi.fn(async (fn: string) => {
      rpcCalls.push(fn)
      return { data: 1, error: null }
    }),
    from: vi.fn((table: string) => {
      if (table === 'generated_content') {
        return chain(
          post ? { data: post, error: null } : { data: null, error: { message: 'gone' } }
        )
      }
      return chain({ data: null, error: null })
    }),
  } as unknown as SupabaseClient

  return { supabase, updates, rpcCalls }
}

describe('editPost', () => {
  it('saves exactly what was sent', async () => {
    const { supabase, updates } = mockSupabase()
    const result = await editPost(supabase, 'user-1', {
      contentId: POST_ID,
      content: 'Spotify cut the team again. Pitch the shows Monday.',
    })

    expect(updates[0].content).toBe('Spotify cut the team again. Pitch the shows Monday.')
    expect(result.content).toBe('Spotify cut the team again. Pitch the shows Monday.')
    expect(result.changed).toBe(true)
    expect(result.updatedAt).toBe(SAVED_AT)
  })

  it('never runs the style enforcer over a hand edit', async () => {
    // The whole point of the endpoint. Every other path that writes `content`
    // sends it through enforceStyleRules, which swaps em dashes for commas,
    // deletes emoji and collapses spacing. Doing that to a sentence somebody
    // just typed tells them their judgement counts for less than a regex.
    const typed = 'Spotify cut the team — again 🎧  and nobody blinked.\n'
    const { supabase, updates } = mockSupabase()

    const result = await editPost(supabase, 'user-1', { contentId: POST_ID, content: typed })

    expect(updates[0].content).toBe(typed)
    expect(result.content).toBe(typed)
    // Guard against the enforcer being wired in later by mistake: if it ever
    // ran, the saved text would equal this instead.
    expect(enforceStyleRules(typed, { emDashes: false, emojis: false })).not.toBe(typed)
  })

  it('captures the original on the first edit', async () => {
    const { supabase, updates } = mockSupabase()
    await editPost(supabase, 'user-1', { contentId: POST_ID, content: 'My own words.' })
    expect(updates[0].original_content).toBe(GENERATED)
  })

  it('never overwrites the original on a later edit', async () => {
    // Otherwise "Back to the original" would mean the last keystroke rather
    // than the post as the model wrote it.
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'My first pass at it.',
        original_content: GENERATED,
        refine_count: 0,
      },
    })

    await editPost(supabase, 'user-1', { contentId: POST_ID, content: 'My second pass.' })
    expect(updates[0].original_content).toBe(GENERATED)
  })

  it('keeps an original captured by a refine', async () => {
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'The refined version.',
        original_content: GENERATED,
        refine_count: 2,
      },
    })

    const result = await editPost(supabase, 'user-1', {
      contentId: POST_ID,
      content: 'The refined version, tidied.',
    })

    expect(updates[0].original_content).toBe(GENERATED)
    expect(result.canRevert).toBe(true)
  })

  it('spends nothing: no refine_count, no daily allowance', async () => {
    // Chris's decision, made concrete. Hand edits are free and unlimited on
    // every tier; only model calls spend an allowance.
    const { supabase, updates, rpcCalls } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: GENERATED,
        original_content: null,
        refine_count: 2,
      },
    })

    const result = await editPost(supabase, 'user-1', { contentId: POST_ID, content: 'Edited.' })

    expect(rpcCalls).toEqual([])
    expect(Object.keys(updates[0])).toEqual(['content', 'original_content'])
    expect(result.refineCount).toBe(2)
  })

  it('still saves for a post that has spent every refine', async () => {
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: GENERATED,
        original_content: 'The original.',
        refine_count: MAX_REFINES_PER_POST,
      },
    })

    const result = await editPost(supabase, 'user-1', { contentId: POST_ID, content: 'Edited.' })

    expect(updates[0].content).toBe('Edited.')
    expect(result.refineCount).toBe(MAX_REFINES_PER_POST)
  })

  it("refuses a post that is not the caller's", async () => {
    const { supabase, updates } = mockSupabase({ post: null })
    await expect(
      editPost(supabase, 'user-1', { contentId: POST_ID, content: 'Not mine.' })
    ).rejects.toThrow(EditNotFoundError)
    expect(updates).toHaveLength(0)
  })

  it('refuses text with nothing in it', async () => {
    const { supabase, updates } = mockSupabase()
    await expect(
      editPost(supabase, 'user-1', { contentId: POST_ID, content: '   \n\t ' })
    ).rejects.toThrow(EditInputError)
    expect(updates).toHaveLength(0)
  })

  it('refuses text past the platform ceiling', async () => {
    const { supabase, updates } = mockSupabase()
    const tooLong = 'a'.repeat(maxCharsFor('linkedin') + 1)

    await expect(
      editPost(supabase, 'user-1', { contentId: POST_ID, content: tooLong })
    ).rejects.toThrow(EditInputError)
    expect(updates).toHaveLength(0)
  })

  it('allows a newsletter the length a newsletter is allowed', async () => {
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'newsletter',
        content: GENERATED,
        original_content: null,
        refine_count: 0,
      },
    })
    const long = 'a'.repeat(maxCharsFor('newsletter'))

    await editPost(supabase, 'user-1', { contentId: POST_ID, content: long })
    expect(updates[0].content).toBe(long)
  })

  it('writes nothing when the text has not changed', async () => {
    // Blur fires whenever focus leaves the box, usually with nothing edited.
    // Writing anyway would capture an original_content on a post nobody has
    // touched, lighting up "Back to the original" with nothing behind it.
    const { supabase, updates } = mockSupabase()
    const result = await editPost(supabase, 'user-1', { contentId: POST_ID, content: GENERATED })

    expect(updates).toHaveLength(0)
    expect(result.changed).toBe(false)
    expect(result.canRevert).toBe(false)
    expect(result.content).toBe(GENERATED)
  })

  it('scores the saved text for display and acts on none of it', async () => {
    const { supabase, updates } = mockSupabase()
    const sloppy = "This isn't a restructure, it's a retreat."

    const result = await editPost(supabase, 'user-1', { contentId: POST_ID, content: sloppy })

    expect(result.slop.score).toBeGreaterThan(0)
    expect(result.slop.summary).toContain('negation-assertion')
    expect(result.slop.repaired).toBe(false)
    // Scored, reported, and saved anyway.
    expect(updates[0].content).toBe(sloppy)
  })

  it('scores the prose rather than the credit line', async () => {
    // splitAttribution first, matching what refine reports. Appending a credit
    // moves the closing sentence, which silences the engagement-bait detector.
    const { supabase } = mockSupabase()
    const withCredit = 'A clean, ordinary sentence about the news.\n\nSource: Music Ally'

    const result = await editPost(supabase, 'user-1', {
      contentId: POST_ID,
      content: withCredit,
    })

    expect(result.slop.summary).toBe('clean')
  })

  it('reports a failed write rather than claiming a save', async () => {
    const { supabase } = mockSupabase({ saveError: { message: 'connection reset' } })
    await expect(
      editPost(supabase, 'user-1', { contentId: POST_ID, content: 'Edited.' })
    ).rejects.toThrow(EditInputError)
  })
})
