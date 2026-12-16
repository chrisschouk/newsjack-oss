/**
 * What the relevance scorer does with replies that are not a bare integer.
 *
 * `buildScoringPrompt` asks for "ONLY a number from 0 to 100". Models mostly
 * comply. These tests pin what happens when they do not. Two failure modes used
 * to be invisible in production, and #164 (29 Sep 2026) fixed both:
 *
 *   1. A wrapped reply ("Score: 85") failed to parse and fell back to keyword
 *      scoring. It now reads the first number.
 *
 *   2. A reply on a 0-1 scale ("0.85") parsed to 0 and silently dropped the
 *      story below MIN_RELEVANCE_TO_STORE. A decimal no greater than 1 is now
 *      read as a fraction.
 *
 * A reply with no number still falls back to keywords, and says so.
 *
 * No network and no key: `completePrompt` is stubbed.
 */

import { describe, it, expect, vi } from 'vitest'
import { scoreStoryDetailed, keywordScore, MIN_RELEVANCE_TO_STORE } from './score'

function replying(text: string) {
  return {
    completePrompt: vi.fn(async () => ({
      text,
      model: 'stub',
      provider: 'openrouter' as const,
    })),
  }
}

const TITLE = 'Streaming service announces a new royalty split'
const SUMMARY = 'The platform says the change follows months of artist pressure.'

describe('relevance scoring of non-bare-integer replies', () => {
  it.each([
    ['85', 0.85],
    ['  85  ', 0.85],
    ['85/100', 0.85],
    ['85%', 0.85],
    ['100', 1],
    ['Score: 85', 0.85],
    ['**85**', 0.85],
    ['I would rate this 85', 0.85],
    ['Relevance: 85/100', 0.85],
  ])('accepts %j as a model score', async (reply, expected) => {
    const result = await scoreStoryDetailed(TITLE, SUMMARY, 'music', null, replying(reply))
    expect(result.source).toBe('ai')
    expect(result.score).toBeCloseTo(expected, 5)
  })

  it.each(['no', 'not a number', '', '150'])(
    'falls back to keywords on %j, and now says so',
    async (reply) => {
      const result = await scoreStoryDetailed(TITLE, SUMMARY, 'music', null, replying(reply))
      expect(result.source).toBe('keyword_parse_failed')
      expect(result.score).toBeCloseTo(keywordScore(TITLE, SUMMARY, 'music'), 5)
      // The raw reply is retained so a dual-run can show what the model said.
      expect(result.rawText).toBe(reply)
    }
  )

  it.each([
    ['0.85', 0.85],
    ['0.9', 0.9],
    ['1.0', 1],
  ])('reads the fraction %j as %d rather than as zero', async (reply, expected) => {
    const result = await scoreStoryDetailed(TITLE, SUMMARY, 'music', null, replying(reply))
    expect(result.source).toBe('ai')
    expect(result.score).toBeCloseTo(expected, 5)
    expect(result.score).toBeGreaterThanOrEqual(MIN_RELEVANCE_TO_STORE)
  })

  it('records keyword provenance when there is no key at all', async () => {
    const previous = process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_API_KEY
    try {
      const result = await scoreStoryDetailed(TITLE, SUMMARY, 'music')
      expect(result.source).toBe('keyword_no_key')
      expect(result.rawText).toBeNull()
    } finally {
      if (previous !== undefined) process.env.OPENROUTER_API_KEY = previous
    }
  })

  it('records keyword provenance when the call throws', async () => {
    const deps = {
      completePrompt: vi.fn(async () => {
        throw new Error('provider down')
      }),
    }
    const result = await scoreStoryDetailed(TITLE, SUMMARY, 'music', null, deps)
    expect(result.source).toBe('keyword_call_failed')
    expect(result.score).toBeCloseTo(keywordScore(TITLE, SUMMARY, 'music'), 5)
  })

  it('scoreStory still returns exactly the detailed score, unchanged', async () => {
    const { scoreStory } = await import('./score')
    const deps = replying('72')
    const plain = await scoreStory(TITLE, SUMMARY, 'music', null, deps)
    const detailed = await scoreStoryDetailed(TITLE, SUMMARY, 'music', null, replying('72'))
    expect(plain).toBeCloseTo(detailed.score, 5)
  })
})
