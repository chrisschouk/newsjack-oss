import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  hasVoiceSignal,
  resolveStyle,
  buildVoiceInstruction,
  buildSystemPrompt,
  styleConstraints,
  enforceStyleRules,
  HOUSE_STYLE,
  HOUSE_EDITORIAL_STANDARDS,
  HOUSE_EDITORIAL_STANDARDS_LEAN,
  SLOP_WORDS,
  VOICE_MAX_SAMPLES,
  VOICE_SAMPLE_MAX_LENGTH,
  controlDefaultsFrom,
  resolveGenerationConfig,
  MAX_EXTRA_RULES_LENGTH,
  type VoiceProfile,
  type StyleRules,
} from './voice'

function voice(overrides: Partial<VoiceProfile> = {}): VoiceProfile {
  return {
    id: 'v1',
    name: 'Test voice',
    tone: 'wry and direct',
    sample_posts: ['A real post I wrote.'],
    avoid_words: [],
    allow_em_dashes: false,
    allow_emojis: false,
    allow_hashtags: true,
    sign_off: null,
    default_heat: 2,
    default_humanise: 2,
    default_formality: 1,
    default_length: 'standard',
    default_include_source: false,
    generation: null,
    ...overrides,
  }
}

describe('hasVoiceSignal', () => {
  it('is false for null', () => {
    expect(hasVoiceSignal(null)).toBe(false)
  })

  it('is false when tone is blank and there are no non-empty samples', () => {
    expect(hasVoiceSignal(voice({ tone: '   ', sample_posts: ['', '  '] }))).toBe(false)
  })

  it('is true when tone carries signal', () => {
    expect(hasVoiceSignal(voice({ tone: 'punchy', sample_posts: [] }))).toBe(true)
  })

  it('is true when at least one sample has content', () => {
    expect(hasVoiceSignal(voice({ tone: null, sample_posts: ['', 'real one'] }))).toBe(true)
  })

  it('tolerates missing arrays without throwing', () => {
    expect(
      hasVoiceSignal({ ...voice({ tone: null }), sample_posts: undefined as unknown as string[] })
    ).toBe(false)
  })
})

describe('resolveStyle', () => {
  it('returns the house defaults when there is no voice', () => {
    expect(resolveStyle(null)).toEqual(HOUSE_STYLE)
  })

  it("honours the user's toggles verbatim", () => {
    const style = resolveStyle(
      voice({
        allow_emojis: true,
        allow_em_dashes: true,
        allow_hashtags: false,
        sign_off: '— The team',
      })
    )
    expect(style).toEqual({ emojis: true, emDashes: true, hashtags: false, signOff: '— The team' })
  })

  it('normalises a blank sign-off to null', () => {
    expect(resolveStyle(voice({ sign_off: '   ' })).signOff).toBeNull()
  })
})

describe('buildVoiceInstruction', () => {
  it('includes tone when present', () => {
    expect(buildVoiceInstruction(voice({ tone: 'sardonic' }))).toContain(
      'Tone and personality: sardonic'
    )
  })

  it('caps the number of sample posts at VOICE_MAX_SAMPLES', () => {
    const many = Array.from({ length: VOICE_MAX_SAMPLES + 3 }, (_, i) => `sample ${i}`)
    const out = buildVoiceInstruction(voice({ sample_posts: many }))
    expect(out).toContain(`Example ${VOICE_MAX_SAMPLES}:`)
    expect(out).not.toContain(`Example ${VOICE_MAX_SAMPLES + 1}:`)
  })

  it('truncates an over-long sample to VOICE_SAMPLE_MAX_LENGTH', () => {
    const long = 'x'.repeat(VOICE_SAMPLE_MAX_LENGTH + 500)
    const out = buildVoiceInstruction(voice({ sample_posts: [long] }))
    const quoted = out.match(/"""(x+)"""/)?.[1] ?? ''
    expect(quoted.length).toBe(VOICE_SAMPLE_MAX_LENGTH)
  })

  it('lists avoid words when present', () => {
    const out = buildVoiceInstruction(voice({ avoid_words: ['synergy', ' leverage '] }))
    expect(out).toContain('Never use these words or phrases: synergy, leverage.')
  })

  it('omits the avoid line when there are no avoid words', () => {
    expect(buildVoiceInstruction(voice({ avoid_words: [] }))).not.toContain('Never use these words')
  })
})

describe('buildSystemPrompt', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns just the house standards when there is no voice', () => {
    expect(buildSystemPrompt(null)).toBe(HOUSE_EDITORIAL_STANDARDS)
  })

  it('appends the voice instruction to the house standards', () => {
    const out = buildSystemPrompt(voice({ tone: 'blunt' }))
    expect(out.startsWith(HOUSE_EDITORIAL_STANDARDS)).toBe(true)
    expect(out).toContain('Tone and personality: blunt')
  })

  it('bakes the anti-slop rules into every generation', () => {
    // Present with no voice...
    expect(buildSystemPrompt(null)).toContain('Kill AI slop')
    for (const word of SLOP_WORDS) {
      expect(buildSystemPrompt(null)).toContain(word)
    }
    // ...and still present when a custom voice is layered on top.
    expect(buildSystemPrompt(voice({ tone: 'blunt' }))).toContain('Kill AI slop')
  })

  it('uses the lean house standards when NEWSJACK_LEAN_SYSTEM_PROMPT=1', () => {
    vi.stubEnv('NEWSJACK_LEAN_SYSTEM_PROMPT', '1')
    expect(buildSystemPrompt(null)).toBe(HOUSE_EDITORIAL_STANDARDS_LEAN)
    expect(buildSystemPrompt(null).length).toBeLessThan(HOUSE_EDITORIAL_STANDARDS.length)
    expect(buildSystemPrompt(null)).toContain('Kill AI slop')
    for (const word of SLOP_WORDS) {
      expect(buildSystemPrompt(null)).toContain(word)
    }
  })

  it('tells the voice block that it overrides house phrasing but not the slop rules', () => {
    const out = buildVoiceInstruction(voice({ tone: 'blunt' }))
    expect(out).toContain('overrides the generic house phrasing')
    expect(out).toContain('anti-slop')
  })
})

describe('styleConstraints', () => {
  const strict: StyleRules = { emojis: false, emDashes: false, hashtags: false, signOff: null }

  it('bans emojis, em-dashes and hashtags when all are off', () => {
    const out = styleConstraints(strict, 'twitter')
    expect(out).toContain('Do not use emojis.')
    expect(out).toContain('Do not use em-dashes')
    expect(out).toContain('Do not use hashtags.')
  })

  it('allows emojis and em-dashes when enabled', () => {
    const out = styleConstraints({ ...strict, emojis: true, emDashes: true }, 'linkedin')
    expect(out).toContain('Emojis are allowed')
    expect(out).toContain('Em-dashes are allowed.')
  })

  it('gives platform-specific hashtag guidance when hashtags are allowed', () => {
    expect(styleConstraints({ ...strict, hashtags: true }, 'twitter')).toContain(
      'Up to 2 relevant hashtags'
    )
    expect(styleConstraints({ ...strict, hashtags: true }, 'linkedin')).toContain(
      'A hashtag or two at most'
    )
  })

  it('adds a sign-off only for non-twitter platforms', () => {
    const withSignoff: StyleRules = { ...strict, signOff: 'Cheers, Sam' }
    expect(styleConstraints(withSignoff, 'linkedin')).toContain('Cheers, Sam')
    expect(styleConstraints(withSignoff, 'newsletter')).toContain('Cheers, Sam')
    expect(styleConstraints(withSignoff, 'twitter')).not.toContain('Cheers, Sam')
  })

  it('renders each rule as a bullet line', () => {
    for (const line of styleConstraints(strict, 'twitter').split('\n')) {
      expect(line.startsWith('- ')).toBe(true)
    }
  })
})

describe('enforceStyleRules', () => {
  const house = { emDashes: false, emojis: false }

  // The two strings DeepSeek actually returned when the prompt already said
  // "no em-dashes". Both are regression cases, not hypotheticals.
  it('removes the en dash DeepSeek substituted in a lead draft', () => {
    const real =
      "Barry Can't Swim just dropped a French touch bomb with 'Dance Dance Dance' – all filtered disco chops and euphoric builds."
    const out = enforceStyleRules(real, house)
    expect(out).not.toMatch(/[–—]/)
    expect(out).toContain("'Dance Dance Dance', all filtered disco chops")
  })

  it('removes the em dash DeepSeek used in an angle', () => {
    const real = "disco's revival isn't just nostalgia—it's a fresh, euphoric reinvention."
    const out = enforceStyleRules(real, house)
    expect(out).not.toMatch(/[–—]/)
    expect(out).toBe("disco's revival isn't just nostalgia, it's a fresh, euphoric reinvention.")
  })

  it('keeps dashes when the voice profile allows them', () => {
    const text = 'Spotify paid out more — and the per-stream rate still fell.'
    expect(enforceStyleRules(text, { emDashes: true, emojis: false })).toBe(text)
  })

  it('leaves numeric ranges alone, they are typography not a tell', () => {
    const out = enforceStyleRules('Streams grew 10–15% across 2020–2024.', house)
    expect(out).toBe('Streams grew 10–15% across 2020–2024.')
  })

  it('strips emojis unless the voice allows them', () => {
    expect(enforceStyleRules('Big news 🎧 today', house)).toBe('Big news today')
    expect(enforceStyleRules('Big news 🎧 today', { emDashes: false, emojis: true })).toBe(
      'Big news 🎧 today'
    )
  })

  it('removes a multi-codepoint emoji whole, leaving no residue', () => {
    // Flag + ZWJ family sequence: naive stripping leaves stray joiners behind.
    const text = 'Tour news \u{1F1EC}\u{1F1E7} and \u{1F468}\u200D\u{1F469}\u200D\u{1F466} today'
    const out = enforceStyleRules(text, house)
    expect(out).toBe('Tour news and today')
    expect(out).not.toMatch(/[\u200D\uFE0F]/)
  })

  it('preserves paragraph breaks while collapsing stray spacing', () => {
    const out = enforceStyleRules('First line.  Still first.\n\nSecond para.', house)
    expect(out).toBe('First line. Still first.\n\nSecond para.')
  })

  it('drops a dangling dash rather than leaving a stray comma', () => {
    expect(enforceStyleRules('— Spotify paid out more.', house)).toBe('Spotify paid out more.')
  })

  it('does not double up punctuation when a dash follows a comma', () => {
    expect(enforceStyleRules('More payouts, — and a lower rate.', house)).toBe(
      'More payouts, and a lower rate.'
    )
  })
})

describe('controlDefaultsFrom', () => {
  it('is null when there is no profile', () => {
    expect(controlDefaultsFrom(null)).toBeNull()
  })

  it('maps the saved columns onto the controls shape', () => {
    expect(
      controlDefaultsFrom(
        voice({
          default_heat: 4,
          default_humanise: 3,
          default_formality: 0,
          default_length: 'long',
          default_include_source: true,
        })
      )
    ).toEqual({ heat: 4, humanise: 3, formality: 0, length: 'long', includeSource: true })
  })

  it('returns the dials even when the profile carries no voice signal', () => {
    // A user can set dials without pasting sample posts. hasVoiceSignal gates
    // tone and samples; it must never gate the dials.
    const dialsOnly = voice({ tone: '   ', sample_posts: [], default_heat: 4 })
    expect(hasVoiceSignal(dialsOnly)).toBe(false)
    expect(controlDefaultsFrom(dialsOnly)).toMatchObject({ heat: 4 })
  })
})

describe('resolveStyle with dials present', () => {
  it('ignores the dials — they never leak into StyleRules', () => {
    const withDials = voice({ default_heat: 4, default_humanise: 3, default_length: 'long' })
    expect(resolveStyle(withDials)).toEqual(resolveStyle(voice()))
  })
})

describe('hasVoiceSignal, on the fields that used not to count', () => {
  it('counts words to avoid on their own', () => {
    // The case behind "I edited my voice and nothing changed": a user who
    // filled in only this field was silently getting the house voice.
    expect(hasVoiceSignal(voice({ tone: null, sample_posts: [], avoid_words: ['synergy'] }))).toBe(
      true
    )
  })

  it('counts a sign-off on its own', () => {
    expect(
      hasVoiceSignal(
        voice({ tone: null, sample_posts: [], avoid_words: [], sign_off: 'More soon, Chris' })
      )
    ).toBe(true)
  })

  it('still ignores whitespace in either of them', () => {
    expect(
      hasVoiceSignal(
        voice({ tone: '  ', sample_posts: ['  '], avoid_words: ['  '], sign_off: '  ' })
      )
    ).toBe(false)
  })
})

describe('buildVoiceInstruction, when there is nothing to describe', () => {
  it('returns nothing for a profile carrying only a sign-off', () => {
    // resolveStyle applies the sign-off without help from the prompt, so a lead
    // paragraph announcing a brand voice would describe nothing at all.
    expect(
      buildVoiceInstruction(
        voice({ tone: null, sample_posts: [], avoid_words: [], sign_off: 'More soon' })
      )
    ).toBe('')
  })

  it('leaves the system prompt as the house standards alone in that case', () => {
    const profile = voice({ tone: null, sample_posts: [], avoid_words: [], sign_off: 'More soon' })
    expect(buildSystemPrompt(profile)).toBe(HOUSE_EDITORIAL_STANDARDS)
  })

  it('still describes a profile that carries only words to avoid', () => {
    const instruction = buildVoiceInstruction(
      voice({ tone: null, sample_posts: [], avoid_words: ['synergy'] })
    )
    expect(instruction).toContain('synergy')
    expect(instruction).toContain("user's own brand voice")
  })
})

describe('resolveGenerationConfig', () => {
  it('returns no rules for a profile without one', () => {
    expect(resolveGenerationConfig(null)).toEqual({ extraRules: '' })
    expect(resolveGenerationConfig(voice({ generation: null }))).toEqual({ extraRules: '' })
  })

  it('passes extra rules through, trimmed', () => {
    expect(
      resolveGenerationConfig(voice({ generation: { extra_rules: '  No exclamation marks.  ' } }))
        .extraRules
    ).toBe('No exclamation marks.')
  })

  it('accepts a temperature a provider will take', () => {
    expect(resolveGenerationConfig(voice({ generation: { temperature: 0.3 } })).temperature).toBe(
      0.3
    )
  })

  it('drops a temperature outside the range, rather than sending it on', () => {
    // The column is jsonb and the CLI writes to it directly, so this is a real
    // value to expect, not a hypothetical.
    for (const temperature of [-1, 2, 12, Number.NaN, 'hot']) {
      expect(
        resolveGenerationConfig(voice({ generation: { temperature: temperature as number } }))
          .temperature
      ).toBeUndefined()
    }
  })

  it('accepts a workable token ceiling and drops an unworkable one', () => {
    expect(resolveGenerationConfig(voice({ generation: { max_tokens: 2048 } })).maxTokens).toBe(
      2048
    )
    expect(
      resolveGenerationConfig(voice({ generation: { max_tokens: 10 } })).maxTokens
    ).toBeUndefined()
    expect(
      resolveGenerationConfig(voice({ generation: { max_tokens: 99999 } })).maxTokens
    ).toBeUndefined()
  })

  it('never returns a model, because the web app resolves that in lib/ai.ts', () => {
    const resolved = resolveGenerationConfig(
      voice({ generation: { model: 'deepseek/deepseek-chat' } })
    )
    expect(resolved).not.toHaveProperty('model')
  })
})

describe('resolveGenerationConfig, on the field with no schema behind it', () => {
  it('ignores a non-string rather than throwing on every generation', () => {
    // /api/settings/generation stores whatever JSON arrives, so this is a real
    // value to expect. Before, .trim() on it threw inside every generate and
    // refine for that account, surfacing as a 503 that read like an outage.
    for (const value of [123, true, {}, []] as unknown[]) {
      expect(
        resolveGenerationConfig(voice({ generation: { extra_rules: value as string } })).extraRules,
        String(value)
      ).toBe('')
    }
  })

  it('caps the length, since it rides on every prompt', () => {
    const long = 'x'.repeat(MAX_EXTRA_RULES_LENGTH + 500)
    expect(
      resolveGenerationConfig(voice({ generation: { extra_rules: long } })).extraRules
    ).toHaveLength(MAX_EXTRA_RULES_LENGTH)
  })
})
