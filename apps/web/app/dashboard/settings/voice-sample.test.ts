import { describe, it, expect } from 'vitest'
import {
  SAMPLE_STORIES,
  MAX_SAMPLE_INPUT_CHARS,
  isOversizedInput,
  profileFromForm,
  sampleStoryFor,
  splitAvoidWords,
  splitSamplePosts,
  voiceSignature,
  type VoiceSampleInput,
} from './voice-sample'
import { INDUSTRIES } from './industries'
import { hasVoiceSignal, VOICE_MAX_SAMPLES } from '@/lib/voice'
import { DEFAULT_CONTROLS } from '@/lib/controls'

function form(overrides: Partial<VoiceSampleInput> = {}): VoiceSampleInput {
  return {
    tone: '',
    samples: '',
    avoid: '',
    allowEmDashes: false,
    allowEmojis: false,
    allowHashtags: true,
    signOff: '',
    controls: DEFAULT_CONTROLS,
    ...overrides,
  }
}

describe('sample stories', () => {
  it('has one for every industry the settings page offers', () => {
    for (const industry of INDUSTRIES) {
      expect(SAMPLE_STORIES[industry.id], `no sample story for ${industry.id}`).toBeDefined()
    }
  })

  it('never carries a URL, so a made-up story cannot render a real-looking link', () => {
    for (const story of Object.values(SAMPLE_STORIES)) {
      expect(story.url).toBeNull()
      expect(story.title.length).toBeGreaterThan(0)
      expect(story.summary.length).toBeGreaterThan(0)
    }
  })

  it('falls back to the music story for an unknown or absent slug', () => {
    expect(sampleStoryFor('tech')).toBe(SAMPLE_STORIES.tech)
    expect(sampleStoryFor('not-a-slug')).toBe(SAMPLE_STORIES.music)
    expect(sampleStoryFor(null)).toBe(SAMPLE_STORIES.music)
    expect(sampleStoryFor(undefined)).toBe(SAMPLE_STORIES.music)
  })
})

describe('splitting the form fields', () => {
  it('splits posts on blank lines and drops the empties', () => {
    expect(splitSamplePosts('one\n\ntwo\n\n\n   \n\nthree')).toEqual(['one', 'two', 'three'])
    expect(splitSamplePosts('   ')).toEqual([])
  })

  it('splits avoid words on commas and newlines', () => {
    expect(splitAvoidWords('leverage, delve\nunlock,,')).toEqual(['leverage', 'delve', 'unlock'])
  })
})

describe('profileFromForm', () => {
  it('caps posts and banned words exactly where saving does', () => {
    const samples = Array.from({ length: 9 }, (_, i) => `post ${i}`).join('\n\n')
    const avoid = Array.from({ length: 60 }, (_, i) => `word${i}`).join(', ')
    const profile = profileFromForm(form({ samples, avoid }))
    expect(profile.sample_posts).toHaveLength(VOICE_MAX_SAMPLES)
    expect(profile.avoid_words).toHaveLength(50)
  })

  it('turns blank text into null, the way the saved row stores it', () => {
    const profile = profileFromForm(form({ tone: '   ', signOff: '  ' }))
    expect(profile.tone).toBeNull()
    expect(profile.sign_off).toBeNull()
  })

  it('carries the source dial, which the editor used to drop on seeding', () => {
    const profile = profileFromForm(
      form({ controls: { ...DEFAULT_CONTROLS, includeSource: true } })
    )
    expect(profile.default_include_source).toBe(true)
  })

  it('clamps a dial value the form should never hold', () => {
    const profile = profileFromForm(form({ controls: { heat: 99, length: 'epic' } }))
    // Numeric axes clamp to their top value; an unknown length falls back.
    expect(profile.default_heat).toBe(4)
    expect(profile.default_length).toBe(DEFAULT_CONTROLS.length)
  })

  it('agrees with lib/voice on what counts as signal', () => {
    expect(hasVoiceSignal(profileFromForm(form()))).toBe(false)
    expect(hasVoiceSignal(profileFromForm(form({ tone: 'Blunt, dry' })))).toBe(true)
    expect(hasVoiceSignal(profileFromForm(form({ samples: 'A real post.' })))).toBe(true)
    // Both of these shape the output, so both count. The editor's own copy of
    // this rule used to say otherwise.
    expect(hasVoiceSignal(profileFromForm(form({ avoid: 'leverage' })))).toBe(true)
    expect(hasVoiceSignal(profileFromForm(form({ signOff: 'More soon.' })))).toBe(true)
    // Formatting toggles alone still are not a voice.
    expect(hasVoiceSignal(profileFromForm(form({ allowEmojis: true })))).toBe(false)
  })
})

describe('voiceSignature', () => {
  it('is stable across edits that change nothing about the output', () => {
    const a = voiceSignature(form({ tone: 'Blunt', samples: 'One post.' }))
    const b = voiceSignature(form({ tone: '  Blunt  ', samples: 'One post.\n\n\n' }))
    expect(a).toBe(b)
  })

  it('changes when the tone changes', () => {
    expect(voiceSignature(form({ tone: 'Blunt' }))).not.toBe(voiceSignature(form({ tone: 'Warm' })))
  })

  it('changes when a sample post changes', () => {
    expect(voiceSignature(form({ samples: 'One.' }))).not.toBe(
      voiceSignature(form({ samples: 'One.\n\nTwo.' }))
    )
  })

  it('changes when a dial moves', () => {
    expect(voiceSignature(form())).not.toBe(
      voiceSignature(form({ controls: { ...DEFAULT_CONTROLS, heat: 4 } }))
    )
  })

  it('changes when a formatting toggle flips', () => {
    expect(voiceSignature(form())).not.toBe(voiceSignature(form({ allowEmojis: true })))
  })
})

describe('isOversizedInput', () => {
  it('accepts a full profile', () => {
    const samples = Array.from({ length: VOICE_MAX_SAMPLES }, () => 'x'.repeat(1500)).join('\n\n')
    expect(isOversizedInput(form({ samples, tone: 'x'.repeat(500) }))).toBe(false)
  })

  it('rejects text no voice profile would hold', () => {
    expect(isOversizedInput(form({ samples: 'x'.repeat(MAX_SAMPLE_INPUT_CHARS + 1) }))).toBe(true)
  })
})
