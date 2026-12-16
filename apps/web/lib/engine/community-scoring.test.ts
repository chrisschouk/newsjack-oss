import { describe, it, expect } from 'vitest'
import { heatScore, blendRelevance } from './community-scoring'

describe('heatScore', () => {
  it('maps zero engagement to zero', () => {
    expect(heatScore({ upvotes: 0, comments: 0 })).toBe(0)
  })

  it('maps high engagement to near-one', () => {
    expect(heatScore({ upvotes: 5000, comments: 900 })).toBeGreaterThan(0.9)
  })

  it('is monotonically non-decreasing as engagement rises', () => {
    const low = heatScore({ upvotes: 10, comments: 2 })
    const mid = heatScore({ upvotes: 100, comments: 20 })
    const high = heatScore({ upvotes: 1000, comments: 200 })
    expect(mid).toBeGreaterThanOrEqual(low)
    expect(high).toBeGreaterThanOrEqual(mid)
  })

  it('clamps to 1.0 for very high engagement', () => {
    expect(heatScore({ upvotes: 1_000_000, comments: 100_000 })).toBeLessThanOrEqual(1)
  })
})

describe('blendRelevance', () => {
  it('blends editorial and heat into the 0-1 range', () => {
    const out = blendRelevance(0.8, 0.6)
    expect(out).toBeGreaterThanOrEqual(0)
    expect(out).toBeLessThanOrEqual(1)
  })

  it('amplifies a high-heat item above its editorial floor', () => {
    const base = blendRelevance(0.5, 0.4)
    const hot = blendRelevance(0.5, 0.9)
    expect(hot).toBeGreaterThan(base)
  })

  it('yields a positive score for a community-only story with zero editorial', () => {
    const out = blendRelevance(0, 0.7)
    expect(out).toBeGreaterThan(0)
  })

  it('keeps a zero-heat high-editorial story at its editorial-weighted value', () => {
    expect(blendRelevance(0.9, 0)).toBeCloseTo(0.9 * 0.6, 6)
  })
})