/**
 * Tests for the generation orchestration module.
 *
 * Tests through the interface: call `generatePost` with known inputs and a
 * stubbed Supabase client, assert on returned content and usage. No HTTP
 * layer, no real AI calls.
 */

import { describe, it, expect, vi } from 'vitest'
import {
  generatePost,
  GenerationClaimError,
  GenerationInputError,
  GenerationLimitError,
  GenerationRefusedError,
} from './generate'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CompleteOptions, CompleteResult } from './ai'
import { AllModelsFailedError, ProviderError } from './ai'

/** Minimal mock Supabase client for testing orchestration. */
function mockSupabase(overrides?: {
  subscription?: { tier: string } | null
  tierLimits?: { stories_per_day: number; has_custom_voice: boolean }
  story?: Record<string, unknown> | null
  /**
   * What claim_generation() returns: the count after this generation was
   * claimed, or -1 when the day's allowance is spent.
   */
  claimed?: number
  /** Makes the claim RPC itself fail, as opposed to refusing the claim. */
  claimError?: { message: string }
  voiceProfile?: Record<string, unknown> | null
}): SupabaseClient {
  const {
    subscription = { tier: 'free' },
    tierLimits = { stories_per_day: 3, has_custom_voice: false },
    story = {
      id: 'story-1',
      title: 'Test story',
      summary: 'A summary',
      source_name: 'Test source',
      url: 'https://example.com/story',
    },
    claimed = 1,
    claimError = undefined,
    voiceProfile = null,
  } = overrides ?? {}

  const single = (data: unknown) => ({ data, error: null })
  const maybeSingle = (data: unknown) => ({ data, error: null })
  const ok = () => ({ data: null, error: null })

  function chain(returnVal: unknown) {
    const inner = {
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue(single(returnVal)),
      maybeSingle: vi.fn().mockResolvedValue(maybeSingle(returnVal)),
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      rpc: vi.fn().mockResolvedValue(ok()),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
    }
    inner.eq = vi.fn().mockReturnValue(inner)
    inner.select = vi.fn().mockReturnValue(inner)
    inner.update = vi.fn().mockReturnValue(inner)
    inner.insert = vi.fn().mockReturnValue(inner)
    inner.rpc = vi.fn().mockResolvedValue(ok())
    inner.order = vi.fn().mockReturnValue(inner)
    inner.limit = vi.fn().mockReturnValue(inner)
    return inner
  }

  const subscriptionChain = chain(subscription)
  const tierLimitChain = chain(tierLimits)
  const dailyUsageChain = chain(null)
  const storyChain = chain(story)
  const generatedContentChain = chain([{ ...story, id: 'gen-1' }])
  const voiceChain = chain(voiceProfile)

  return {
    from: vi.fn((table: string) => {
      if (table === 'subscriptions') return subscriptionChain
      if (table === 'tier_limits') return tierLimitChain
      if (table === 'daily_usage') return dailyUsageChain
      if (table === 'stories') return storyChain
      if (table === 'generated_content') return generatedContentChain
      if (table === 'voice_profiles') return voiceChain
      return chain(null)
    }),
    rpc: vi.fn(async (fn: string) =>
      fn === 'claim_generation'
        ? { data: claimError ? null : claimed, error: claimError ?? null }
        : { data: null, error: null }
    ),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
    },
  } as unknown as SupabaseClient
}

function mockCompletion(text: string = 'Generated post content here'): CompleteResult {
  return { text, model: 'test-model', provider: 'openrouter' }
}

describe('generatePost', () => {
  it('generates content for a story', async () => {
    const supabase = mockSupabase()
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt: async () => mockCompletion() }
    )

    expect(result.content).toBe('Generated post content here')
    expect(result.platform).toBe('twitter')
    expect(result.usedVoice).toBe(false)
    expect(result.canUseVoice).toBe(false)
    expect(result.usage.used).toBe(1)
    expect(result.usage.limit).toBe(3)
    expect(result.usage.tier).toBe('free')
  })

  it('generates content from an article payload (extension path)', async () => {
    const supabase = mockSupabase()
    const result = await generatePost(
      supabase,
      'user-1',
      {
        platform: 'linkedin',
        article: {
          title: 'Article title',
          description: 'Article description',
          url: 'https://example.com/article',
          source: 'Article source',
        },
      },
      { completePrompt: async () => mockCompletion('LinkedIn post') }
    )

    expect(result.content).toBe('LinkedIn post')
    expect(result.platform).toBe('linkedin')
    expect(result.format).toBe('story')
  })

  it('charges a preview without creating a Post or marking the Story used', async () => {
    const supabase = mockSupabase()

    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'linkedin', mode: 'preview' },
      { completePrompt: async () => mockCompletion('Preview Jack') }
    )

    expect(result.content).toBe('Preview Jack')
    expect(result.contentId).toBeUndefined()
    expect(supabase.rpc).toHaveBeenCalledWith('claim_generation')

    const generatedContent = (supabase.from as ReturnType<typeof vi.fn>)('generated_content') as {
      insert: ReturnType<typeof vi.fn>
    }
    const stories = (supabase.from as ReturnType<typeof vi.fn>)('stories') as {
      update: ReturnType<typeof vi.fn>
    }
    expect(generatedContent.insert).not.toHaveBeenCalled()
    expect(stories.update).not.toHaveBeenCalled()
  })

  it('throws GenerationInputError when neither storyId nor article is given', async () => {
    const supabase = mockSupabase()
    await expect(
      generatePost(
        supabase,
        'user-1',
        { platform: 'twitter' },
        { completePrompt: async () => mockCompletion() }
      )
    ).rejects.toThrow(GenerationInputError)
  })

  it('throws GenerationLimitError when the claim is refused', async () => {
    // -1 is claim_generation()'s "today is spent". The count is no longer read
    // separately: the claim is the only authority on whether one is left.
    const supabase = mockSupabase({ claimed: -1 })
    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        { completePrompt: async () => mockCompletion() }
      )
    ).rejects.toThrow(GenerationLimitError)
  })

  it('throws GenerationInputError when story is not found', async () => {
    const supabase = mockSupabase({ story: null })
    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'nonexistent', platform: 'twitter' },
        { completePrompt: async () => mockCompletion() }
      )
    ).rejects.toThrow(GenerationInputError)
  })

  it('checks Story ownership before claiming an allowance', async () => {
    const supabase = mockSupabase({ story: null })

    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'another-users-story', platform: 'twitter' },
        { completePrompt: async () => mockCompletion() }
      )
    ).rejects.toThrow(GenerationInputError)

    expect(supabase.rpc).not.toHaveBeenCalledWith('claim_generation')
  })

  it('enforces style rules on the Jack', async () => {
    const supabase = mockSupabase()
    // Pass content that has em-dashes (should be replaced)
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: async () => mockCompletion('Some content—with a dash') }
    )
    expect(result.content).not.toContain('—')
    expect(result.content).toContain(', with a dash')
  })

  it('uses custom voice when profile has tone signal', async () => {
    const supabase = mockSupabase({
      tierLimits: { stories_per_day: 10, has_custom_voice: true },
      voiceProfile: {
        name: 'Test Voice',
        tone: 'warm and conversational',
        sample_posts: [],
        avoid_words: [],
        allow_em_dashes: false,
        allow_emojis: false,
        allow_hashtags: true,
        sign_off: null,
        default_heat: 2,
        default_humanise: 2,
        default_formality: 1,
        default_length: 'standard',
      },
    })
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt: async () => mockCompletion('Voice-tuned content') }
    )
    expect(result.usedVoice).toBe(true)
    expect(result.canUseVoice).toBe(true)
  })

  it('reports usage correctly for a free tier', async () => {
    const supabase = mockSupabase()
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'newsletter' },
      { completePrompt: async () => mockCompletion('Newsletter content') }
    )
    expect(result.usage.used).toBe(1)
    expect(result.usage.limit).toBe(3)
    expect(result.usage.tier).toBe('free')
  })

  it('propagates AI provider errors', async () => {
    const supabase = mockSupabase()
    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        {
          completePrompt: async () => {
            throw new Error('Provider unavailable')
          },
        }
      )
    ).rejects.toThrow('Provider unavailable')
  })
})

/**
 * The story every test below shares, so an assertion about attribution is
 * checking the pipeline rather than a fixture detail.
 */
const STORY_SOURCE = 'Test source'
const STORY_URL = 'https://example.com/story'

/** A draft with no slop in it, so the repair pass stays out of the way. */
const CLEAN_DRAFT = 'Spotify cut the podcast team this morning. Pitch the orphaned shows on Monday.'

/** One negation-assertion, which is enough to send a draft back for a rewrite. */
const SLOPPY_DRAFT =
  "This isn't a restructure, it's a retreat. The team is gone as of this morning."

describe('the slop repair pass', () => {
  it('leaves a clean draft alone and makes one model call', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete).toHaveBeenCalledTimes(1)
    expect(result.content).toBe(CLEAN_DRAFT)
    expect(result.slop.repaired).toBe(false)
    expect(result.slop.score).toBe(0)
    expect(result.slop.summary).toBe('clean')
    expect(result.slop.scrubbed).toBe(false)
    expect(result.slop.stillDirty).toBe(false)
  })

  it('sends a sloppy draft back once and returns the cleaner rewrite', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockResolvedValueOnce(mockCompletion(CLEAN_DRAFT))

    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete).toHaveBeenCalledTimes(2)
    expect(result.content).toBe(CLEAN_DRAFT)
    expect(result.slop.repaired).toBe(true)
    expect(result.slop.score).toBe(0)
  })

  it('hands the rewrite the draft and the specific violations', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockResolvedValueOnce(mockCompletion(CLEAN_DRAFT))

    await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    const repairPrompt = complete.mock.calls[1][0].prompt
    expect(repairPrompt).toContain(SLOPPY_DRAFT)
    expect(repairPrompt).toContain('negation-assertion')
  })

  it('keeps the draft when the rewrite comes back worse', async () => {
    const worse =
      "It isn't a restructure, it's a retreat. We should leverage the delve into this realm."
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockResolvedValueOnce(mockCompletion(worse))

    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(result.content).toBe(SLOPPY_DRAFT)
    expect(result.slop.repaired).toBe(false)
  })

  it('still returns the draft when the repair call fails outright', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockRejectedValueOnce(new Error('all providers failed'))

    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    // A repair improves a post; it is never what produces one.
    expect(result.content).toBe(SLOPPY_DRAFT)
    expect(result.slop.repaired).toBe(false)
  })

  it('runs the rewrite under the same system prompt as the draft', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockResolvedValueOnce(mockCompletion(CLEAN_DRAFT))

    await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[1][0].system).toBe(complete.mock.calls[0][0].system)
  })

  it('strips a comment-farming closer without a model call', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) =>
      mockCompletion(`${CLEAN_DRAFT} What do you think?`)
    )
    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(result.content).toBe(CLEAN_DRAFT)
    expect(complete).toHaveBeenCalledTimes(1)
  })
})

describe('the refusal guard', () => {
  const REFUSAL = "I can't write this post because the story appears to contain fabricated details."

  it('retries a refusal with the hardened framing rather than saving it', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(REFUSAL))
      .mockResolvedValueOnce(mockCompletion(CLEAN_DRAFT))

    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(result.content).toBe(CLEAN_DRAFT)
    expect(complete.mock.calls[1][0].prompt).toContain('confirmed, real, current news')
  })

  it('throws rather than showing a refusal when the retry refuses too', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(REFUSAL))

    await expect(
      generatePost(
        mockSupabase(),
        'user-1',
        { storyId: 'story-1', platform: 'linkedin' },
        { completePrompt: complete }
      )
    ).rejects.toThrow(GenerationRefusedError)
  })

  it('does not treat a long newsletter as a refusal on length alone', async () => {
    // isPublishablePost defaults to a 2000-character ceiling, which is under a
    // deep-dive's own brief. The platform ceiling is what stops a legitimate
    // newsletter being thrown away.
    // Varied sentence lengths, so the length is the only thing under test and
    // the draft does not also trip the rhythm detector into a repair pass.
    const long = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0
        ? 'The team is gone.'
        : 'Around 200 roles went from the podcast division this morning, a week after the company cited podcast growth on its earnings call.'
    ).join(' ')
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion("I'm sorry, I cannot help."))
      .mockResolvedValue(mockCompletion(long))

    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'newsletter' },
      { completePrompt: complete }
    )

    expect(result.content.length).toBeGreaterThan(2000)
  })
})

describe('source attribution', () => {
  it('is off by default', async () => {
    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: async () => mockCompletion(CLEAN_DRAFT) }
    )

    expect(result.content).toBe(CLEAN_DRAFT)
    expect(result.controls.includeSource).toBe(false)
  })

  it('appends the outlet and the link when the dial is on', async () => {
    const result = await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin', controls: { includeSource: true } },
      { completePrompt: async () => mockCompletion(CLEAN_DRAFT) }
    )

    expect(result.content).toBe(`${CLEAN_DRAFT}\n\nSource: ${STORY_SOURCE}, ${STORY_URL}`)
    expect(result.controls.includeSource).toBe(true)
  })

  it('tells the model not to write its own credit', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'twitter', controls: { includeSource: true } },
      { completePrompt: complete }
    )

    const prompt = complete.mock.calls[0][0].prompt
    expect(prompt).toContain('Do not write the source')
    // A single tweet has 280 to share, so the model is told what is left.
    expect(prompt).toMatch(/keep the post itself under \d+ characters/)
  })

  it('appends after the repair pass, so a rewrite cannot paraphrase the link', async () => {
    const complete = vi
      .fn(async (_options: CompleteOptions) => mockCompletion(''))
      .mockResolvedValueOnce(mockCompletion(SLOPPY_DRAFT))
      .mockResolvedValueOnce(mockCompletion(CLEAN_DRAFT))

    await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin', controls: { includeSource: true } },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[1][0].prompt).not.toContain(STORY_URL)
  })

  it('credits the outlet alone when the story has no link', async () => {
    const supabase = mockSupabase({
      story: {
        id: 'story-1',
        title: 'Test story',
        summary: 'A summary',
        source_name: 'MBW',
        url: null,
      },
    })
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'linkedin', controls: { includeSource: true } },
      { completePrompt: async () => mockCompletion(CLEAN_DRAFT) }
    )

    expect(result.content).toBe(`${CLEAN_DRAFT}\n\nSource: MBW`)
  })
})

describe('voiceStatus', () => {
  const withVoice = (voiceProfile: Record<string, unknown> | null) =>
    mockSupabase({ tierLimits: { stories_per_day: 10, has_custom_voice: true }, voiceProfile })

  const run = (supabase: ReturnType<typeof mockSupabase>) =>
    generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: async () => mockCompletion(CLEAN_DRAFT) }
    )

  it('reports not-entitled when the tier has no custom voice', async () => {
    const result = await run(mockSupabase())
    expect(result.voiceStatus).toBe('not-entitled')
    expect(result.canUseVoice).toBe(false)
  })

  it('reports none when the tier allows a voice and there is no profile', async () => {
    const result = await run(withVoice(null))
    expect(result.voiceStatus).toBe('none')
    expect(result.canUseVoice).toBe(true)
  })

  it('reports no-signal when the profile is saved but empty', async () => {
    // The case that had people re-editing a voice that was never going to
    // apply: a saved profile whose prompt-shaping fields are all blank.
    const result = await run(
      withVoice({
        name: 'My voice',
        tone: '   ',
        sample_posts: [],
        avoid_words: [],
        sign_off: null,
      })
    )
    expect(result.voiceStatus).toBe('no-signal')
    expect(result.usedVoice).toBe(false)
  })

  it('reports applied when the profile carries only words to avoid', async () => {
    const result = await run(
      withVoice({
        name: 'My voice',
        tone: null,
        sample_posts: [],
        avoid_words: ['synergy'],
        sign_off: null,
      })
    )
    expect(result.voiceStatus).toBe('applied')
    expect(result.usedVoice).toBe(true)
  })

  it('reports applied when the profile carries a tone', async () => {
    const result = await run(
      withVoice({ name: 'My voice', tone: 'wry and direct', sample_posts: [], avoid_words: [] })
    )
    expect(result.voiceStatus).toBe('applied')
  })

  it('strips hashtags and avoid_words from a draft when the profile forbids them', async () => {
    const complete = vi.fn(async () =>
      mockCompletion(
        "Here's the thing: sync payouts moved again for every indie campaign this quarter. #MusicIndustry We should avoid synergy talk."
      )
    )
    const supabase = withVoice({
      name: 'My voice',
      tone: 'blunt',
      sample_posts: ['A real post.'],
      avoid_words: ['synergy'],
      allow_hashtags: false,
      allow_emojis: false,
      allow_em_dashes: false,
    })
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )
    expect(result.voiceStatus).toBe('applied')
    expect(result.content).not.toContain('#')
    expect(result.content.toLowerCase()).not.toContain('synergy')
    expect(result.content.toLowerCase()).not.toMatch(/here's the thing/)
    // Deterministic scrub handled it — no second model call.
    expect(complete).toHaveBeenCalledTimes(1)
    expect(result.slop.stillDirty).toBe(false)

    const gc = (supabase.from as ReturnType<typeof vi.fn>)('generated_content') as {
      insert: ReturnType<typeof vi.fn>
    }
    expect(gc.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        generation_settings: expect.objectContaining({
          voiceStatus: 'applied',
          usedVoice: true,
          stillDirty: false,
        }),
      })
    )
  })
})

describe('the saved generation config', () => {
  const withConfig = (generation: Record<string, unknown> | null) =>
    mockSupabase({
      tierLimits: { stories_per_day: 10, has_custom_voice: true },
      voiceProfile: {
        name: 'My voice',
        tone: 'wry and direct',
        sample_posts: [],
        avoid_words: [],
        generation,
      },
    })

  it('applies extra rules to the system prompt', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    await generatePost(
      withConfig({ extra_rules: 'Never mention streaming payouts.' }),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[0][0].system).toContain('Never mention streaming payouts.')
  })

  it('applies a saved temperature over the one the dials imply', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    await generatePost(
      withConfig({ temperature: 0.2 }),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[0][0].temperature).toBe(0.2)
  })

  it('ignores a temperature outside the range a provider accepts', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    await generatePost(
      withConfig({ temperature: 12 }),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[0][0].temperature).toBeLessThanOrEqual(1)
  })

  it('never lets a saved model reach the provider', async () => {
    const complete = vi.fn(async (_options: CompleteOptions) => mockCompletion(CLEAN_DRAFT))
    await generatePost(
      withConfig({ model: 'not-a-real-model' }),
      'user-1',
      { storyId: 'story-1', platform: 'linkedin' },
      { completePrompt: complete }
    )

    expect(complete.mock.calls[0][0].model).toBeUndefined()
  })
})

describe('the daily cap', () => {
  // The cap had never once fired. increment_content_generated carried no
  // EXECUTE grant for `authenticated`, so every browser generation failed 42501,
  // lib/generate.ts logged it and carried on, and production held 67 generated
  // posts against 47 counted. Every uncapped generation was a paid model call.

  it('claims before the model is called, not after', async () => {
    const supabase = mockSupabase()
    const completePrompt = vi.fn(async () => mockCompletion())

    await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt }
    )

    const rpc = supabase.rpc as unknown as { mock: { calls: unknown[][] } }
    expect(rpc.mock.calls[0][0]).toBe('claim_generation')
  })

  it('spends nothing on the model when the allowance is gone', async () => {
    const supabase = mockSupabase({ claimed: -1 })
    const completePrompt = vi.fn(async () => mockCompletion())

    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        { completePrompt }
      )
    ).rejects.toThrow(GenerationLimitError)

    expect(completePrompt).not.toHaveBeenCalled()
  })

  it('never generates for free when the claim itself errors', async () => {
    // A claim that fails is not permission to generate. This used to be the
    // whole bug: the RPC errored, the error was swallowed, generation continued.
    const supabase = mockSupabase({ claimError: { message: 'permission denied for function' } })
    const completePrompt = vi.fn(async () => mockCompletion())

    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        { completePrompt }
      )
    ).rejects.toThrow(GenerationClaimError)

    expect(completePrompt).not.toHaveBeenCalled()
  })

  it('never calls the old increment, which would charge the generation twice', async () => {
    const supabase = mockSupabase()
    await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt: async () => mockCompletion() }
    )

    const rpc = supabase.rpc as unknown as { mock: { calls: unknown[][] } }
    expect(rpc.mock.calls.map((c) => c[0])).not.toContain('increment_content_generated')
  })

  it('reports the claimed count as usage, not a count nobody wrote', async () => {
    const supabase = mockSupabase({
      claimed: 2,
      tierLimits: { stories_per_day: 3, has_custom_voice: false },
    })
    const result = await generatePost(
      supabase,
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt: async () => mockCompletion() }
    )

    expect(result.usage).toEqual({ used: 2, limit: 3, tier: 'free' })
  })
})

describe('refunding a generation the user never received', () => {
  // The free tier is one a day and /welcome step 4 spends it, so a provider
  // outage during first run would otherwise block onboarding until midnight.

  it('refunds when every model fails', async () => {
    const releaseGeneration = vi.fn(async () => {})
    const supabase = mockSupabase()

    await expect(
      generatePost(
        supabase,
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        {
          completePrompt: async () => {
            throw new AllModelsFailedError([
              { model: 'a/one', status: 429, reason: 'rate_limit', message: 'busy' },
            ])
          },
          releaseGeneration,
        }
      )
    ).rejects.toThrow(AllModelsFailedError)

    expect(releaseGeneration).toHaveBeenCalledWith('user-1')
  })

  it('refunds on a bare provider error too', async () => {
    const releaseGeneration = vi.fn(async () => {})

    await expect(
      generatePost(
        mockSupabase(),
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        {
          completePrompt: async () => {
            throw new ProviderError(503, 'openrouter', 'upstream gone')
          },
          releaseGeneration,
        }
      )
    ).rejects.toThrow(ProviderError)

    expect(releaseGeneration).toHaveBeenCalledTimes(1)
  })

  it('does not refund a refusal, because the model answered and we paid for it', async () => {
    // Otherwise an unparseable story is an unlimited supply of free model calls.
    const releaseGeneration = vi.fn(async () => {})

    await expect(
      generatePost(
        mockSupabase(),
        'user-1',
        { storyId: 'story-1', platform: 'twitter' },
        {
          completePrompt: async () => mockCompletion("I can't write this post."),
          releaseGeneration,
        }
      )
    ).rejects.toThrow(GenerationRefusedError)

    expect(releaseGeneration).not.toHaveBeenCalled()
  })

  it('does not refund a successful generation', async () => {
    const releaseGeneration = vi.fn(async () => {})

    await generatePost(
      mockSupabase(),
      'user-1',
      { storyId: 'story-1', platform: 'twitter' },
      { completePrompt: async () => mockCompletion(), releaseGeneration }
    )

    expect(releaseGeneration).not.toHaveBeenCalled()
  })
})
