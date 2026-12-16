/**
 * Tests for refine orchestration.
 *
 * Through the interface: call refinePost/revertPost with a stubbed Supabase and
 * assert on what comes back and what was written. No HTTP layer, no real model.
 */

import { describe, it, expect, vi } from 'vitest'
import {
  refinePost,
  revertPost,
  RefineInputError,
  RefineLimitError,
  RefineDailyLimitError,
} from './refine-post'
import {
  FIX_TELLS_PRESET_ID,
  MAX_REFINES_PER_POST,
  MAX_REFINES_PER_DAY,
  REFINE_TEMPERATURE,
} from './refine'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CompleteOptions, CompleteResult } from './ai'

const POST_ID = '11111111-1111-4111-8111-111111111111'

interface Harness {
  supabase: SupabaseClient
  updates: Record<string, unknown>[]
  rpcCalls: Array<{ fn: string; args: unknown }>
}

function mockSupabase(overrides?: {
  post?: Record<string, unknown> | null
  voiceProfile?: Record<string, unknown> | null
  hasCustomVoice?: boolean
  saveError?: { message: string } | null
  /** What claim_refine returns: the new day count, or -1 when spent. */
  claim?: number
  claimError?: { message: string } | null
  /** Simulate the compare-and-swap matching no row: another refine got there first. */
  casMiss?: boolean
}): Harness {
  const {
    post = {
      id: POST_ID,
      platform: 'linkedin',
      content: 'Spotify cut the podcast team this morning. Pitch the orphaned shows on Monday.',
      original_content: null,
      refine_count: 0,
      controls: null,
    },
    voiceProfile = null,
    hasCustomVoice = false,
    saveError = null,
    claim = 1,
    claimError = null,
    casMiss = false,
  } = overrides ?? {}

  const updates: Record<string, unknown>[] = []
  const rpcCalls: Array<{ fn: string; args: unknown }> = []

  /** Chainable and awaitable, so `.eq().eq()` works for both reads and writes. */
  function chain(result: unknown) {
    const obj: Record<string, unknown> = {}
    obj.select = () => obj
    obj.eq = () => obj
    obj.single = async () => result
    obj.maybeSingle = async () => result
    obj.update = (payload: Record<string, unknown>) => {
      updates.push(payload)
      // Chainable for any number of .eq() filters, awaitable on its own, and
      // resolvable through .select() — the real update ends
      // .eq(id).eq(user_id).eq(refine_count).select('id').
      const result = { data: casMiss ? [] : [{ id: POST_ID }], error: saveError }
      const chain: Record<string, unknown> = {}
      chain.eq = () => chain
      chain.select = () => chain
      chain.then = (resolve: (v: unknown) => void) => resolve(result)
      return chain
    }
    return obj
  }

  const supabase = {
    rpc: vi.fn(async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args })
      return { data: claim, error: claimError }
    }),
    from: vi.fn((table: string) => {
      if (table === 'generated_content') {
        return chain(
          post ? { data: post, error: null } : { data: null, error: { message: 'gone' } }
        )
      }
      if (table === 'subscriptions') return chain({ data: { tier: 'pro' }, error: null })
      if (table === 'tier_limits') {
        return chain({ data: { has_custom_voice: hasCustomVoice }, error: null })
      }
      if (table === 'voice_profiles') return chain({ data: voiceProfile, error: null })
      return chain({ data: null, error: null })
    }),
  } as unknown as SupabaseClient

  return { supabase, updates, rpcCalls }
}

const completion = (text: string): CompleteResult => ({
  text,
  model: 'test-model',
  provider: 'openrouter',
})

const stub = (text: string) => vi.fn(async (_options: CompleteOptions) => completion(text))

const REWRITE = 'Spotify cut the podcast team. Pitch the orphans Monday.'

describe('refinePost', () => {
  it('rewrites the post and saves the result', async () => {
    const { supabase, updates } = mockSupabase()
    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: stub(REWRITE) }
    )

    expect(result.content).toBe(REWRITE)
    expect(result.refineCount).toBe(1)
    expect(result.refinesRemaining).toBe(MAX_REFINES_PER_POST - 1)
    expect(updates[0].content).toBe(REWRITE)
    expect(updates[0].refine_count).toBe(1)
  })

  it('reports the slop score either side of the change', async () => {
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: "This isn't a restructure, it's a retreat.",
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })
    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: FIX_TELLS_PRESET_ID },
      // Over MIN_PUBLISHABLE_CHARS: a rewrite shorter than that is not a post.
      { completePrompt: stub('Spotify is retreating from podcasts, and quietly.') }
    )

    expect(result.slopBefore.score).toBeGreaterThan(0)
    expect(result.slopAfter.score).toBe(0)
  })

  it('repairs a dirty model rewrite before saving it', async () => {
    const dirty = 'Spotify has made its choice. Bold. Ruthless. Final. The podcast team is gone.'
    const clean = 'Spotify has made its choice and cut the podcast team for good.'
    const complete = vi
      .fn<(options: CompleteOptions) => Promise<CompleteResult>>()
      .mockResolvedValueOnce(completion(dirty))
      .mockResolvedValueOnce(completion(clean))
    const { supabase, updates } = mockSupabase()

    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: complete }
    )

    expect(complete).toHaveBeenCalledTimes(2)
    expect(result.content).toBe(clean)
    expect(result.slopAfter.stillDirty).toBe(false)
    expect(updates[0].content).toBe(clean)
  })

  it('refuses once the post has used its allowance', async () => {
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'A post.',
        original_content: 'The original.',
        refine_count: MAX_REFINES_PER_POST,
        controls: null,
      },
    })

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub(REWRITE) }
      )
    ).rejects.toThrow(RefineLimitError)
  })

  it('refuses when there is nothing to act on', async () => {
    const { supabase } = mockSupabase()
    await expect(
      refinePost(supabase, 'user-1', { contentId: POST_ID }, { completePrompt: stub(REWRITE) })
    ).rejects.toThrow(RefineInputError)
  })

  it("refuses a post that is not the caller's", async () => {
    const { supabase } = mockSupabase({ post: null })
    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub(REWRITE) }
      )
    ).rejects.toThrow(RefineInputError)
  })

  it('captures the original on the first refine', async () => {
    const { supabase, updates } = mockSupabase()
    await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: stub(REWRITE) }
    )
    expect(updates[0].original_content).toContain('Spotify cut the podcast team this morning')
  })

  it('never overwrites the original on a later refine', async () => {
    // Otherwise revert would only ever undo one step, which is not what the
    // button says it does.
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'The once-refined version.',
        original_content: 'The post as generated.',
        refine_count: 1,
        controls: null,
      },
    })
    await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: stub(REWRITE) }
    )
    expect(updates[0].original_content).toBe('The post as generated.')
  })

  it('keeps the source credit away from the model and puts it back after', async () => {
    const credit = 'Source: Music Business Worldwide, https://example.com/cuts'
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: `Spotify cut the podcast team.\n\n${credit}`,
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })
    const complete = stub(REWRITE)

    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[0][0].prompt).not.toContain(credit)
    expect(result.content).toBe(`${REWRITE}\n\n${credit}`)
  })

  it('rejects an unusable rewrite without touching the saved post', async () => {
    const { supabase, updates } = mockSupabase()
    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub("I'm sorry, I can't help with that.") }
      )
    ).rejects.toThrow(RefineInputError)
    expect(updates).toHaveLength(0)
  })

  it('surfaces a save failure rather than claiming success', async () => {
    const { supabase } = mockSupabase({ saveError: { message: 'write failed' } })
    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub(REWRITE) }
      )
    ).rejects.toThrow(RefineInputError)
  })

  it("rewrites in the user's voice when the tier allows one", async () => {
    const { supabase } = mockSupabase({
      hasCustomVoice: true,
      voiceProfile: { name: 'My voice', tone: 'wry and direct', sample_posts: [], avoid_words: [] },
    })
    const complete = stub(REWRITE)
    await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: complete }
    )
    expect(complete.mock.calls[0][0].system).toContain('wry and direct')
  })
})

describe('revertPost', () => {
  const refined = {
    id: POST_ID,
    platform: 'linkedin',
    content: 'The refined version.',
    original_content: 'The post as generated.',
    refine_count: 2,
    controls: null,
  }

  it('puts the post back to how it was generated', async () => {
    const { supabase, updates } = mockSupabase({ post: refined })
    const result = await revertPost(supabase, 'user-1', POST_ID)

    expect(result.content).toBe('The post as generated.')
    expect(updates[0].content).toBe('The post as generated.')
    expect(updates[0].original_content).toBeNull()
    expect(result.canRevert).toBe(false)
  })

  it('does not refund the refines already spent', async () => {
    // Refunding would make refine-then-revert an unlimited loop, and the cap
    // exists to bound model calls rather than to bound edits.
    const { supabase } = mockSupabase({ post: refined })
    const result = await revertPost(supabase, 'user-1', POST_ID)
    expect(result.refineCount).toBe(2)
    expect(result.refinesRemaining).toBe(MAX_REFINES_PER_POST - 2)
  })

  it('refuses when the post has never been refined', async () => {
    const { supabase } = mockSupabase()
    await expect(revertPost(supabase, 'user-1', POST_ID)).rejects.toThrow(RefineInputError)
  })
})

describe('sampling', () => {
  const withDials = (controls: Record<string, unknown> | null, content = 'A short post.') =>
    mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content,
        original_content: null,
        refine_count: 0,
        controls,
      },
    })

  it('runs at the fixed refine temperature whatever the post was generated at', async () => {
    // The dials used to set this, so a hot-take post was edited at 0.95 while
    // the prompt asked for a surgical change. The two disagreed.
    for (const controls of [
      { heat: 4, humanise: 3, formality: 0, length: 'long' },
      { heat: 0, humanise: 0, formality: 3, length: 'short' },
      null,
    ]) {
      const { supabase } = withDials(controls)
      const complete = stub(REWRITE)
      await refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: complete }
      )
      expect(complete.mock.calls[0][0].temperature, JSON.stringify(controls)).toBe(
        REFINE_TEMPERATURE
      )
    }
  })

  it('gives a long post the room it needs rather than the dial default', async () => {
    // Newsletter deliberately: LinkedIn's 3000-character ceiling sits below the
    // point where the length estimate could exceed the dial default, so this
    // case only exists on the long-form platform the guard was written for.
    const long = 'A real sentence about the cuts. '.repeat(150)
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'newsletter',
        content: long,
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })
    const complete = stub(REWRITE)

    await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: complete }
    )

    // An older post carries no dials, so the dial ceiling alone would cut this
    // off partway through.
    expect(complete.mock.calls[0][0].maxTokens).toBeGreaterThan(1024)
    expect(complete.mock.calls[0][0].maxTokens).toBeLessThanOrEqual(4096)
  })
})

describe("the day's allowance", () => {
  it('claims one before spending a model call', async () => {
    const { supabase, rpcCalls } = mockSupabase()
    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: stub(REWRITE) }
    )

    expect(rpcCalls).toHaveLength(1)
    expect(rpcCalls[0].fn).toBe('claim_refine')
    // No arguments: the user comes from auth.uid() and the ceiling is fixed in
    // SQL, because both were forgeable when the function took them.
    expect(rpcCalls[0].args).toBeUndefined()
    expect(result.dailyRemaining).toBe(MAX_REFINES_PER_DAY - 1)
  })

  it('refuses once the day is spent, without calling the model', async () => {
    // -1 is what claim_refine returns when its atomic update was refused.
    const { supabase } = mockSupabase({ claim: -1 })
    const complete = stub(REWRITE)

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: complete }
      )
    ).rejects.toThrow(RefineDailyLimitError)
    expect(complete).not.toHaveBeenCalled()
  })

  it('reports the allowance running down', async () => {
    const { supabase } = mockSupabase({ claim: MAX_REFINES_PER_DAY })
    const result = await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: stub(REWRITE) }
    )
    expect(result.dailyRemaining).toBe(0)
  })

  it('treats a failed claim as a refusal rather than a free pass', async () => {
    // If the counter cannot be written, the safe reading is that the call is
    // unbounded, so it does not happen.
    const { supabase } = mockSupabase({ claimError: { message: 'rpc exploded' } })
    const complete = stub(REWRITE)

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: complete }
      )
    ).rejects.toThrow(RefineInputError)
    expect(complete).not.toHaveBeenCalled()
  })

  it('checks the per-post cap before touching the day, so a spent post costs nothing', async () => {
    const { supabase, rpcCalls } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'A post.',
        original_content: 'The original.',
        refine_count: MAX_REFINES_PER_POST,
        controls: null,
      },
    })

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub(REWRITE) }
      )
    ).rejects.toThrow(RefineLimitError)
    expect(rpcCalls).toHaveLength(0)
  })

  it('does not charge the day for an undo, which makes no model call', async () => {
    const { supabase, rpcCalls } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: 'The refined version.',
        original_content: 'The post as generated.',
        refine_count: 2,
        controls: null,
      },
    })
    await revertPost(supabase, 'user-1', POST_ID)
    expect(rpcCalls).toHaveLength(0)
  })
})

describe('concurrent refines of the same post', () => {
  it('refuses the second one rather than letting both increment', async () => {
    // refine_count is read before a model call that takes seconds. Without the
    // compare-and-swap, every request fired in that window reads the same count
    // and writes the same increment: three rounds, N calls each.
    const { supabase } = mockSupabase({ casMiss: true })

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: stub(REWRITE) }
      )
    ).rejects.toThrow(RefineLimitError)
  })
})

describe('an over-long stored post', () => {
  it('is refused before the model sees it', async () => {
    // `content` is a column the owner can write directly through PostgREST or
    // nj_schedule_post, neither of which goes near generatePost, so its length
    // is not something the generation path guarantees.
    const huge = 'x'.repeat(200_000)
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: huge,
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })
    const complete = stub(REWRITE)

    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: complete }
      )
    ).rejects.toThrow(RefineInputError)
    expect(complete).not.toHaveBeenCalled()
  })

  it('never asks a provider for an absurd completion', async () => {
    // Just under the platform ceiling, so it passes the length check but would
    // still have produced a huge max_tokens from the length estimate.
    const long = 'A real sentence about the cuts. '.repeat(90)
    const { supabase } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: long,
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })
    const complete = stub(REWRITE)

    await refinePost(
      supabase,
      'user-1',
      { contentId: POST_ID, presetId: 'shorter' },
      { completePrompt: complete }
    )
    expect(complete.mock.calls[0][0].maxTokens).toBeLessThanOrEqual(4096)
  })
})

describe('the slop figures shown to the user', () => {
  it('keeps the credit out of scoring and refuses a rewrite that remains dirty', async () => {
    // slopBefore is taken with the credit stripped, so slopAfter has to be too.
    // Scoring the recombined text pushes the closing sentence out of last
    // place, which silences the engagement-bait detector and reports an
    // improvement that is partly an artefact, right next to an undo button.
    const credit = 'Source: Music Business Worldwide, https://example.com/cuts'
    const { supabase, updates } = mockSupabase({
      post: {
        id: POST_ID,
        platform: 'linkedin',
        content: `Spotify cut the team.\n\n${credit}`,
        original_content: null,
        refine_count: 0,
        controls: null,
      },
    })

    // A closing question the deterministic stripper leaves alone (it only
    // removes the comment-farming family) but the scorer still counts.
    const withTell = 'Spotify cut the team. Is anyone still commissioning podcasts there?'

    const complete = stub(withTell)
    await expect(
      refinePost(
        supabase,
        'user-1',
        { contentId: POST_ID, presetId: 'shorter' },
        { completePrompt: complete }
      )
    ).rejects.toThrow(
      'The rewrite still contains a blocked writing pattern. Try again, or change the instruction.'
    )

    expect(complete).toHaveBeenCalledTimes(2)
    for (const [options] of complete.mock.calls) expect(options.prompt).not.toContain(credit)
    expect(updates).toHaveLength(0)
  })
})
