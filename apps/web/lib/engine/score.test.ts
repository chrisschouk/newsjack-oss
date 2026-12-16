/**
 * Tests for the scoring module — pure keyword fallback tests and stubbed AI
 * scoring tests through the interface.
 */

import { describe, it, expect } from 'vitest'
import { keywordScore, parseAiScore, scoreStory, INDUSTRY_KEYWORDS } from './score'

describe('keywordScore', () => {
  it('returns the base score (0.5) for neutral text', () => {
    const score = keywordScore('A normal day', 'Nothing special happened', 'music')
    expect(score).toBe(0.5)
  })

  it('boosts for high-value terms like "breaking"', () => {
    const score = keywordScore('Breaking news in music', 'Major announcement', 'music')
    expect(score).toBeGreaterThan(0.5)
  })

  it('boosts for industry-signal terms in music', () => {
    const score = keywordScore('New album announced', 'Artist releases track', 'music')
    // 'new' + 'album' + 'artist' + 'track' should add signal
    expect(score).toBeGreaterThan(0.7)
  })

  it('penalises out-of-industry terms for music', () => {
    const score = keywordScore(
      'AI model startup raises series A',
      'LLM training SaaS funding',
      'music'
    )
    // penalty words like 'ai model', 'llm', 'startup funding' etc should reduce score
    expect(score).toBeLessThan(0.5)
  })

  it('penalises music terms when scoring for tech', () => {
    const score = keywordScore(
      'New album and single release from artist',
      'Band goes on tour',
      'tech'
    )
    expect(score).toBeLessThan(0.5)
  })

  it('clamps to 0.05 minimum', () => {
    // Completely unrelated to any industry — penalty words only
    const score = keywordScore('x y z', 'a b c', 'music')
    expect(score).toBeGreaterThanOrEqual(0.05)
  })

  it('clamps to 1.0 maximum', () => {
    const score = keywordScore(
      'Breaking: new album launches exclusive first report',
      'New study shows growth in streaming market',
      'music'
    )
    expect(score).toBeLessThanOrEqual(1.0)
  })

  it('covers every industry in INDUSTRY_KEYWORDS', () => {
    // Run keywordScore with each known industry and confirm it doesn't throw
    for (const slug of Object.keys(INDUSTRY_KEYWORDS)) {
      expect(() => keywordScore('test title', 'test summary', slug)).not.toThrow()
    }
  })

  it('performs keyword fallback score for unknown industry (no penalty/signal)', () => {
    const score = keywordScore('Breaking news', 'Big announcement', 'unknown-industry')
    // No industry keywords for 'unknown-industry', so just base + high value boost
    expect(score).toBeGreaterThan(0.5)
    expect(score).toBeLessThan(0.8)
  })
})

describe('scoreStory', () => {
  it('uses keyword fallback when no API keys are available', async () => {
    // Thin wrapper: without API keys it calls keywordScore
    const score = await scoreStory('New album', 'Artist releases', 'music')
    expect(score).toBeGreaterThan(0)
    expect(score).toBeLessThanOrEqual(1)
  })

  it('uses a stubbed AI scorer when provided via deps', async () => {
    const score = await scoreStory('Test', 'Test', 'music', null, {
      completePrompt: async () => ({ text: '85', model: 'test', provider: 'openrouter' }),
    })
    expect(score).toBe(0.85)
  })

  it('falls back to keyword when AI stub returns invalid score', async () => {
    const score = await scoreStory('New album', 'Artist release', 'music', null, {
      completePrompt: async () => ({ text: 'not-a-number', model: 'test', provider: 'openrouter' }),
    })
    // Falls back to keyword scoring
    expect(score).toBeGreaterThan(0)
    expect(score).toBeLessThanOrEqual(1)
  })

  it('incorporates focus into the AI scoring prompt', async () => {
    let usedPrompt = ''
    await scoreStory('Test story', 'Test summary', 'music', 'electronic dance', {
      completePrompt: async (opts) => {
        usedPrompt = opts.prompt
        return { text: '70', model: 'test', provider: 'openrouter' }
      },
    })
    expect(usedPrompt).toContain('electronic dance')
  })
})

describe('parseAiScore', () => {
  it.each([
    ['85', 0.85],
    ['72.5', 0.725],
    ['Score: 72', 0.72],
    ['72/100', 0.72],
    ['0', 0],
    ['100', 1],
  ])('reads %s out of 100', (text, expected) => {
    expect(parseAiScore(text)).toBeCloseTo(expected)
  })

  it('reads a decimal no greater than 1 as a fraction, not as zero', () => {
    expect(parseAiScore('0.85')).toBeCloseTo(0.85)
    expect(parseAiScore('1.0')).toBe(1)
  })

  it.each(['not-a-number', '', '150', '-5'])('rejects %s so the keyword fallback runs', (text) => {
    expect(parseAiScore(text)).toBeNull()
  })
})
