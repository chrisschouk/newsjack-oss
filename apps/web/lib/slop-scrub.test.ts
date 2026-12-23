/**
 * Deterministic scrubber tests — no LLM involved.
 */

import { describe, it, expect } from 'vitest'
import { scoreSlop } from '@/lib/slop-score'
import { needsRepair } from '@/lib/slop-repair'
import {
  replaceSlopWords,
  scrubSlop,
  stripHashtags,
  stripWrappers,
  scrubSplitNegation,
} from '@/lib/slop-scrub'
import { SLOP_WORDS } from '@/lib/voice'
import { SLOPPY_POSTS, CLEAN_POSTS } from '@/lib/slop-fixtures'

describe('scrubSlop', () => {
  it('strips hashtags when forbidden', () => {
    expect(stripHashtags('Hello #MusicIndustry world')).toBe('Hello world')
    expect(scrubSlop('Hello #MusicIndustry world', { hashtags: false })).not.toContain('#')
  })

  it('strips wrappers the model sometimes returns', () => {
    expect(stripWrappers('"""\nA real post.\n"""')).toBe('A real post.')
    expect(stripWrappers('```\nA real post.\n```')).toBe('A real post.')
  })

  it('strips banned words and avoid_words without an LLM', () => {
    const out = scrubSlop('We should delve into this genuinely.', {
      avoidWords: ['genuinely'],
    })
    expect(out.toLowerCase()).not.toContain('delve')
    expect(out.toLowerCase()).not.toContain('genuinely')
  })

  it.each([
    [
      'Whoever holds the masters holds the leverage in any licensing conversation.',
      'Whoever holds the masters holds the power in any licensing conversation.',
    ],
    ['We should delve into this.', 'We should dig into this.'],
    ['Labels can leverage catalogue.', 'Labels can use catalogue.'],
    ['Leverage the back catalogue.', 'Use the back catalogue.'],
    ['The tour is a testament to patience.', 'The tour is proof of patience.'],
  ])('keeps the sentence whole: %s', (before, after) => {
    expect(scrubSlop(before)).toBe(after)
  })

  it('has a plain word for every banned word, and none of them is banned', () => {
    for (const word of SLOP_WORDS) {
      const out = replaceSlopWords(`The ${word} moved.`)
      expect(out, word).not.toContain(word)
      expect(out, word).toMatch(/^The [a-z].* moved\.$/)
      expect(scoreSlop(out).score, `${word}: ${out}`).toBe(0)
    }
  })

  it('scrubs the Astra split-negation tell without an LLM', () => {
    const astra = SLOPPY_POSTS.find((c) => c.id === 'real-astra-split-negation')!
    expect(needsRepair(scoreSlop(astra.post))).toBe(true)
    const cleaned = scrubSlop(astra.post)
    expect(cleaned).not.toMatch(/We're not chatting/i)
    expect(cleaned).toMatch(/We're hiring one/i)
    expect(needsRepair(scoreSlop(cleaned))).toBe(false)
  })

  it('is idempotent on clean posts', () => {
    for (const c of CLEAN_POSTS) {
      const once = scrubSlop(c.post)
      expect(scrubSlop(once)).toBe(once)
    }
  })

  it('leaves ordinary we-not consecutive sentences alone', () => {
    const post = "The deal is not closed yet. We're waiting on legal before anything goes public."
    expect(scrubSplitNegation(post)).toContain('not closed yet')
    expect(scoreSlop(post).score).toBe(0)
  })
})
