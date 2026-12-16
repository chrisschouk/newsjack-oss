import { describe, it, expect } from 'vitest'
import {
  generateRequestSchema,
  buildPrompt,
  hasArticlePayload,
  articleToStoryData,
  isOverDailyLimit,
  buildUsagePayload,
  type StoryData,
} from './helpers'
import { HOUSE_STYLE, type StyleRules } from '@/lib/voice'
import { DEFAULT_CONTROLS, resolveControls } from '@/lib/controls'

const story: StoryData = {
  title: 'Spotify cuts podcast team',
  summary: 'A summary',
  source_name: 'MBW',
  url: 'https://example.com',
}

describe('generateRequestSchema', () => {
  it('accepts a valid web request with a story id', () => {
    const parsed = generateRequestSchema.parse({ storyId: 's1', platform: 'twitter' })
    expect(parsed.platform).toBe('twitter')
  })

  it('accepts an extension request with an article payload', () => {
    const parsed = generateRequestSchema.parse({
      platform: 'linkedin',
      source: 'extension',
      article: { title: 't', description: 'd', url: 'u', source: 's' },
    })
    expect(parsed.article?.title).toBe('t')
  })

  it('rejects an unknown platform', () => {
    expect(() => generateRequestSchema.parse({ platform: 'tiktok' })).toThrow()
  })

  it('rejects a missing platform', () => {
    expect(() => generateRequestSchema.parse({ storyId: 's1' })).toThrow()
  })

  it('accepts a request with no controls, so older clients keep working', () => {
    const parsed = generateRequestSchema.parse({ storyId: 's1', platform: 'twitter' })
    expect(parsed.controls).toBeUndefined()
  })

  it('accepts a partial set of controls', () => {
    const parsed = generateRequestSchema.parse({
      storyId: 's1',
      platform: 'twitter',
      controls: { heat: 4 },
    })
    expect(parsed.controls).toEqual({ heat: 4 })
  })

  it('rejects out-of-range dial values', () => {
    const base = { storyId: 's1', platform: 'twitter' }
    expect(() => generateRequestSchema.parse({ ...base, controls: { heat: 9 } })).toThrow()
    expect(() => generateRequestSchema.parse({ ...base, controls: { humanise: -1 } })).toThrow()
    expect(() => generateRequestSchema.parse({ ...base, controls: { formality: 4 } })).toThrow()
    expect(() => generateRequestSchema.parse({ ...base, controls: { length: 'epic' } })).toThrow()
  })
})

describe('hasArticlePayload', () => {
  it('is true when title and url are present', () => {
    expect(hasArticlePayload({ title: 't', description: 'd', url: 'u', source: 's' })).toBe(true)
  })
  it('is false when the url is missing', () => {
    expect(hasArticlePayload({ title: 't', description: 'd', url: '', source: 's' })).toBe(false)
  })
  it('is false for undefined', () => {
    expect(hasArticlePayload(undefined)).toBe(false)
  })
})

describe('articleToStoryData', () => {
  it('maps the article payload onto the internal story shape', () => {
    expect(
      articleToStoryData({ title: 't', description: 'd', url: 'u', source: 'MBW', date: 'x' })
    ).toEqual({ title: 't', summary: 'd', source_name: 'MBW', url: 'u' })
  })
})

describe('buildPrompt', () => {
  const style: StyleRules = HOUSE_STYLE

  it("puts the writer's notes after the story and leaves them out when blank", () => {
    const notes = 'We lost 30% of playlist adds after the last change.'
    for (const platform of ['twitter', 'linkedin', 'newsletter'] as const) {
      const out = buildPrompt(story, platform, style, undefined, DEFAULT_CONTROLS, notes)
      expect(out).toContain(notes)
      expect(out.indexOf(notes)).toBeGreaterThan(out.indexOf('Source: MBW'))
      expect(out).toContain('Never mention that notes were given')
    }
    expect(buildPrompt(story, 'linkedin', style, undefined, DEFAULT_CONTROLS, '   ')).toBe(
      buildPrompt(story, 'linkedin', style)
    )
  })

  it('embeds the story context in every platform prompt', () => {
    for (const platform of ['twitter', 'linkedin', 'newsletter'] as const) {
      const out = buildPrompt(story, platform, style)
      expect(out).toContain('Spotify cuts podcast team')
      expect(out).toContain('Source: MBW')
    }
  })

  it('applies the twitter character ceiling and style constraints', () => {
    const out = buildPrompt(story, 'twitter', style)
    expect(out).toContain('Under 280 characters')
    expect(out).toContain('Do not use emojis.') // from HOUSE_STYLE via styleConstraints
  })

  it('applies the linkedin length brief', () => {
    expect(buildPrompt(story, 'linkedin', style)).toContain('Between 800 and 1200 characters')
  })

  it('applies the newsletter subject-line format', () => {
    expect(buildPrompt(story, 'newsletter', style)).toContain('SUBJECT LINE:')
  })

  it('falls back to placeholders when summary and source are missing', () => {
    const bare: StoryData = { title: 'T', summary: null, source_name: null, url: null }
    const out = buildPrompt(bare, 'twitter', style)
    expect(out).toContain('Summary: No summary available')
    expect(out).toContain('Source: Unknown')
  })

  it('defaults to the platform default format when none is given', () => {
    // Twitter default is the single post: the 280-char brief.
    expect(buildPrompt(story, 'twitter', style)).toContain('Under 280 characters')
  })

  it('applies a non-default format when its id is given', () => {
    const thread = buildPrompt(story, 'twitter', style, 'thread')
    expect(thread).toContain('a Twitter/X thread')
    expect(thread).toContain('4 to 6 tweets')
  })

  it('renders the linkedin listicle format', () => {
    const out = buildPrompt(story, 'linkedin', style, 'listicle')
    expect(out).toContain('a LinkedIn listicle post')
    expect(out).toContain('numbered list of 4-6 items')
  })

  it('renders the newsletter deep-dive format while keeping the subject header', () => {
    const out = buildPrompt(story, 'newsletter', style, 'deep_dive')
    expect(out).toContain('SUBJECT LINE:')
    expect(out).toContain('Total 300-450 words.')
  })

  it('falls back to the platform default for an unknown format id', () => {
    const out = buildPrompt(story, 'twitter', style, 'not-a-real-format')
    expect(out).toContain('Under 280 characters')
  })

  describe('output dials', () => {
    it('omitting controls is identical to passing the house defaults', () => {
      for (const platform of ['twitter', 'linkedin', 'newsletter'] as const) {
        expect(buildPrompt(story, platform, style)).toBe(
          buildPrompt(story, platform, style, undefined, DEFAULT_CONTROLS)
        )
      }
    })

    it('injects the dial block into every platform prompt', () => {
      for (const platform of ['twitter', 'linkedin', 'newsletter'] as const) {
        expect(buildPrompt(story, platform, style, undefined, DEFAULT_CONTROLS)).toContain(
          'Editorial dials for this post'
        )
      }
    })

    it('carries the hot-take heat text at heat 4', () => {
      const out = buildPrompt(story, 'twitter', style, 'single', {
        ...DEFAULT_CONTROLS,
        heat: 4,
      })
      expect(out).toContain('Heat: hot take')
    })

    it('carries the straight heat text at heat 0', () => {
      const out = buildPrompt(story, 'twitter', style, 'single', {
        ...DEFAULT_CONTROLS,
        heat: 0,
      })
      expect(out).toContain('Heat: straight')
      expect(out).not.toContain('Heat: hot take')
    })

    it('clamps heat up on the hot-take format, which already briefs a contrarian take', () => {
      const out = buildPrompt(story, 'twitter', style, 'hot_take', {
        ...DEFAULT_CONTROLS,
        heat: 0,
      })
      expect(out).toContain('Heat: sharp')
      expect(out).not.toContain('Heat: straight')
    })

    it('keeps the 280 ceiling when a single tweet is set to long', () => {
      const out = buildPrompt(story, 'twitter', style, 'single', {
        ...DEFAULT_CONTROLS,
        length: 'long',
      })
      expect(out).toContain('Never exceed 280')
    })

    it('adds no length line at the standard preset', () => {
      expect(buildPrompt(story, 'linkedin', style, 'story', DEFAULT_CONTROLS)).not.toContain(
        'Length:'
      )
    })

    it('puts the length line inside the format section, above the style constraints', () => {
      const out = buildPrompt(story, 'linkedin', style, 'story', {
        ...DEFAULT_CONTROLS,
        length: 'short',
      })
      expect(out.indexOf('Between 800 and 1200 characters')).toBeLessThan(out.indexOf('Length:'))
      expect(out.indexOf('Length:')).toBeLessThan(out.indexOf('Do not use emojis.'))
    })

    it('keeps the newsletter subject header when dials are applied', () => {
      const out = buildPrompt(story, 'newsletter', style, 'deep_dive', {
        ...DEFAULT_CONTROLS,
        heat: 4,
        length: 'long',
      })
      expect(out).toContain('SUBJECT LINE:')
      expect(out).toContain('Heat: hot take')
      expect(out).toContain('Length: long')
    })

    it('leaves no blank bullets when humanise is off', () => {
      const out = buildPrompt(story, 'twitter', style, 'single', {
        ...DEFAULT_CONTROLS,
        humanise: 0,
      })
      expect(out).not.toMatch(/^-\s*$/m)
    })
  })
})

describe('isOverDailyLimit', () => {
  it('is true at or above a positive limit', () => {
    expect(isOverDailyLimit(3, 3)).toBe(true)
    expect(isOverDailyLimit(4, 3)).toBe(true)
  })
  it('is false below the limit', () => {
    expect(isOverDailyLimit(2, 3)).toBe(false)
  })
  it('treats 0 or negative as unlimited', () => {
    expect(isOverDailyLimit(1000, 0)).toBe(false)
    expect(isOverDailyLimit(1000, -1)).toBe(false)
  })
})

describe('buildUsagePayload', () => {
  it('reports the claimed count as-is', () => {
    // claim_generation() returns the count *after* claiming, so there is nothing
    // to adjust. The old version added one when the increment reported success,
    // which was wrong twice over: the increment never succeeded from a browser,
    // and a count nobody had written was not a fact worth adjusting.
    expect(buildUsagePayload({ used: 3, dailyLimit: 3, tier: 'free' })).toEqual({
      used: 3,
      limit: 3,
      tier: 'free',
    })
  })

  it('reports the 999 sentinel ceiling for an unlimited tier', () => {
    expect(buildUsagePayload({ used: 12, dailyLimit: 0, tier: 'pro' })).toEqual({
      used: 12,
      limit: 999,
      tier: 'pro',
    })
  })
})

describe('the includeSource field on the request schema', () => {
  const parse = (includeSource: unknown) =>
    generateRequestSchema.parse({
      storyId: 's1',
      platform: 'twitter',
      controls: { includeSource },
    }).controls?.includeSource

  it('accepts a real boolean', () => {
    expect(parse(true)).toBe(true)
    expect(parse(false)).toBe(false)
  })

  it('reads the string "false" as false rather than as a truthy string', () => {
    // z.coerce.boolean() is Boolean(value), which would make this true and
    // silently switch attribution on for anyone posting a form-encoded value.
    expect(parse('false')).toBe(false)
    expect(parse('true')).toBe(true)
  })

  it('leaves the field absent when it is absent, so the saved default survives', () => {
    const parsed = generateRequestSchema.parse({
      storyId: 's1',
      platform: 'twitter',
      controls: { heat: 3 },
    })
    expect(parsed.controls?.includeSource).toBeUndefined()
  })

  it('still accepts a request with no controls at all, as the extension sends', () => {
    expect(() => generateRequestSchema.parse({ storyId: 's1', platform: 'twitter' })).not.toThrow()
  })
})

describe('buildPrompt with the source dial on', () => {
  const withSource = resolveControls(null, { includeSource: true })

  it('tells the model not to write its own credit', () => {
    const prompt = buildPrompt(story, 'linkedin', HOUSE_STYLE, undefined, withSource)
    expect(prompt).toContain('Do not write the source')
  })

  it('says nothing about a source when the dial is off', () => {
    const prompt = buildPrompt(story, 'linkedin', HOUSE_STYLE, undefined, DEFAULT_CONTROLS)
    expect(prompt).not.toContain('Do not write the source')
  })

  it('hands back the characters the credit will cost on a single tweet', () => {
    const prompt = buildPrompt(story, 'twitter', HOUSE_STYLE, 'single', withSource)
    expect(prompt).toMatch(/keep the post itself under \d+ characters/)
  })

  it('leaves the budget out of a thread, which has no 280 ceiling', () => {
    const prompt = buildPrompt(story, 'twitter', HOUSE_STYLE, 'thread', withSource)
    expect(prompt).toContain('Do not write the source')
    expect(prompt).not.toMatch(/keep the post itself under/)
  })

  it('says nothing when the story has neither an outlet nor a link to credit', () => {
    const bare = { ...story, source_name: null, url: null }
    const prompt = buildPrompt(bare, 'linkedin', HOUSE_STYLE, undefined, withSource)
    expect(prompt).not.toContain('Do not write the source')
  })

  it('keeps the default prompt byte-identical to before the dial existed', () => {
    // The dial contributes nothing at its default, so an existing user's output
    // is not quietly reshaped by this feature shipping.
    const before = buildPrompt(story, 'linkedin', HOUSE_STYLE, undefined, {
      ...DEFAULT_CONTROLS,
      includeSource: false,
    })
    const after = buildPrompt(story, 'linkedin', HOUSE_STYLE, undefined, DEFAULT_CONTROLS)
    expect(after).toBe(before)
  })
})

describe('generateRequestSchema notes', () => {
  it('accepts trimmed notes up to the limit and rejects longer ones', () => {
    const base = { platform: 'linkedin' as const }
    expect(generateRequestSchema.parse({ ...base, notes: '  my take  ' }).notes).toBe('my take')
    expect(generateRequestSchema.parse(base).notes).toBeUndefined()
    expect(() => generateRequestSchema.parse({ ...base, notes: 'x'.repeat(2001) })).toThrow()
  })
})
