/**
 * Grounding the lead draft on the source article.
 *
 * What matters is that the fetched text reaches the model with an instruction
 * that outranks its memory, and that a story without fetched text produces the
 * prompt the briefing has always sent. The enforcement behaviour around the
 * same function is pinned in briefings-email-enforcement.test.ts.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/ai', () => ({
  completePrompt: vi.fn(),
}))

import { completePrompt } from '@/lib/ai'
import type { CompleteResult } from '@/lib/ai'
import {
  buildLeadDraftPrompt,
  draftVoiceFor,
  generateLeadDraft,
  HOUSE_DRAFT_VOICE,
} from '@/lib/briefings/drafting'

const mockedComplete = vi.mocked(completePrompt)

const ok = (text: string): CompleteResult => ({ text, model: 'mock', provider: 'openrouter' })

const STORY = {
  title: 'Label buys back its catalogue',
  summary: 'A deal closed on Friday.',
  sourceUrl: 'https://example.com/story',
}

const ARTICLE = 'The label paid £40m on Friday, its largest deal to date. Terms stay private.'

beforeEach(() => {
  mockedComplete.mockReset()
  process.env.OPENROUTER_API_KEY = 'test-key'
})

describe('buildLeadDraftPrompt', () => {
  it('carries the article text and the instruction to prefer it over memory', () => {
    const prompt = buildLeadDraftPrompt({ ...STORY, articleText: ARTICLE })
    expect(prompt).toContain(ARTICLE)
    expect(prompt).toContain('ARTICLE TEXT')
    expect(prompt).toMatch(/the article is right and your memory is out of date/i)
  })

  it('omits the article section entirely when there is no article text', () => {
    const prompt = buildLeadDraftPrompt(STORY)
    expect(prompt).not.toContain('ARTICLE TEXT')
    expect(prompt).not.toMatch(/memory is out of date/i)
    expect(prompt).toContain(STORY.title)
    expect(prompt).toContain(STORY.summary)
  })

  it('treats an empty string as no article', () => {
    expect(buildLeadDraftPrompt({ ...STORY, articleText: '' })).not.toContain('ARTICLE TEXT')
  })
})

describe('generateLeadDraft', () => {
  it('sends the article text to the model when the story carries it', async () => {
    mockedComplete.mockResolvedValue(ok('The catalogue is back where it started. Worth watching.'))
    await generateLeadDraft({ ...STORY, articleText: ARTICLE })
    expect(mockedComplete.mock.calls[0][0].prompt).toContain(ARTICLE)
  })

  it('sends the prompt unchanged when the story carries none', async () => {
    mockedComplete.mockResolvedValue(ok('The catalogue is back where it started. Worth watching.'))
    await generateLeadDraft(STORY)
    expect(mockedComplete.mock.calls[0][0].prompt).toBe(buildLeadDraftPrompt(STORY))
  })
})

describe('draftVoiceFor', () => {
  const VOICE = {
    id: 'v1',
    name: 'Me',
    tone: 'Dry and direct.',
    sample_posts: ['Radio still breaks records.'],
    avoid_words: ['synergy'],
    allow_em_dashes: false,
    allow_emojis: false,
    allow_hashtags: true,
    sign_off: null,
    default_heat: 2 as const,
    default_humanise: 1 as const,
    default_formality: 1 as const,
    default_length: 'standard' as const,
    default_include_source: true,
    generation: { extra_rules: 'Never mention playlists.' },
  }

  it('is the house voice when there is no profile', () => {
    expect(draftVoiceFor(null)).toBe(HOUSE_DRAFT_VOICE)
  })

  it("carries the profile's tone, avoid words, hashtag setting and extra rules", () => {
    const voice = draftVoiceFor(VOICE)
    expect(voice.system).toContain('Dry and direct.')
    expect(voice.system).toContain('Never mention playlists.')
    expect(voice.avoidWords).toEqual(['synergy'])
    expect(voice.hashtags).toBe(true)
  })

  it('sends the voice as the system prompt and keeps hashtags in the prompt when allowed', async () => {
    mockedComplete.mockResolvedValue(ok('The catalogue is back where it started. Worth watching.'))
    const voice = draftVoiceFor(VOICE)
    await generateLeadDraft(STORY, voice)
    expect(mockedComplete.mock.calls[0][0].system).toBe(voice.system)
    expect(mockedComplete.mock.calls[0][0].prompt).not.toContain('No hashtags')
  })

  it('keeps the no-hashtags line for the house draft', () => {
    expect(buildLeadDraftPrompt(STORY)).toContain('No hashtags')
  })
})
