import { describe, it, expect } from 'vitest'
import { scoreSlop } from './slop-score'
import {
  HERO_DRAFT,
  SLOP_EXAMPLE_CLEAN,
  SLOP_EXAMPLE_FLAGGED,
  SLOP_EXAMPLE_TELLS,
  type LandingSample,
} from './landing-samples'

const SAMPLES: Array<[string, LandingSample]> = [
  ['hero draft', HERO_DRAFT],
  ['anti-slop: flagged', SLOP_EXAMPLE_FLAGGED],
  ['anti-slop: clean', SLOP_EXAMPLE_CLEAN],
]

describe('homepage sample posts', () => {
  it.each(SAMPLES)('%s scores exactly what the page claims', (_label, sample) => {
    expect(scoreSlop(sample.text).score).toBe(sample.score)
  })

  it('shows a draft the product itself would have sent back', () => {
    // The section only makes sense if the flagged draft would really be
    // repaired: below SLOP_SCORE_LIMIT it would ship as written.
    expect(SLOP_EXAMPLE_FLAGGED.score).toBeGreaterThanOrEqual(3)
  })

  it('lists every rule the flagged draft actually broke', () => {
    const hits = scoreSlop(SLOP_EXAMPLE_FLAGGED.text).hits
    expect(SLOP_EXAMPLE_TELLS.map((t) => t.rule)).toEqual(hits.map((h) => h.category))
    expect(SLOP_EXAMPLE_TELLS.map((t) => t.weight)).toEqual(hits.map((h) => `+${h.weight}`))
  })

  it('ships nothing on the homepage that the scorer would reject', () => {
    for (const sample of [HERO_DRAFT, SLOP_EXAMPLE_CLEAN]) {
      expect(scoreSlop(sample.text).hits).toEqual([])
    }
  })
})
