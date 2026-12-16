import { describe, expect, it } from 'vitest'
import {
  meta,
  storedShadowRowsPath,
  summarise,
  // @ts-expect-error -- plain .mjs probe, no type declarations
} from './jev-shadow-agreement.mjs'

describe('jev-shadow-agreement probe', () => {
  it('asks a question and is cheap', () => {
    expect(meta.id).toBe('jev-shadow-agreement')
    expect(meta.cost).toBe('cheap')
    expect(meta.question).toMatch(/\?$/)
  })

  it('asks only for rows that have been shadow-scored, newest first', () => {
    const params = new URLSearchParams(storedShadowRowsPath(500).split('?')[1])
    expect(params.get('jev_scored_at')).toBe('not.is.null')
    expect(params.get('order')).toBe('jev_scored_at.desc')
    expect(params.get('limit')).toBe('500')
  })

  it('is unknown, not failing, when nothing has been shadow-scored yet', () => {
    const verdict = summarise([])
    expect(verdict.ok).toBeNull()
    expect(verdict.summary).toMatch(/no stored story has a Jev shadow score yet/)
  })

  it('computes band agreement, mean absolute difference, ambiguity rate and cost', () => {
    const rows = [
      // Same band (high), close scores: agrees.
      { relevance_score: 0.9, jev_relevance: 0.8, jev_ambiguous: false, jev_cost_usd: 0.00002 },
      // Different bands (low vs high): disagrees.
      { relevance_score: 0.1, jev_relevance: 0.95, jev_ambiguous: true, jev_cost_usd: 0.00003 },
      // Same band (mid): agrees.
      { relevance_score: 0.5, jev_relevance: 0.55, jev_ambiguous: false, jev_cost_usd: null },
    ]

    const verdict = summarise(rows)

    expect(verdict.ok).toBe(true)
    expect(verdict.detail[0]).toBe('Band agreement: 2/3')
    // |0.9-0.8| + |0.1-0.95| + |0.5-0.55| = 0.1 + 0.85 + 0.05 = 1.0 / 3
    expect(verdict.detail[1]).toBe('Mean absolute difference: 0.3333')
    expect(verdict.detail[2]).toBe('Ambiguity rate: 33.3%')
    expect(verdict.detail[3]).toBe(
      'Cost: $0.000050 total over 2 rows with a reported cost (1 rows unreported)'
    )
  })

  it('ignores rows missing either score', () => {
    const rows = [
      { relevance_score: 0.9, jev_relevance: null, jev_ambiguous: null, jev_cost_usd: null },
      { relevance_score: 0.8, jev_relevance: 0.8, jev_ambiguous: false, jev_cost_usd: 0.00001 },
    ]

    const verdict = summarise(rows)

    expect(verdict.summary).toMatch(/^1 shadow-scored stories/)
  })
})
