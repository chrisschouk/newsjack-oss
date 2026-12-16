/**
 * The shadow wrapper's whole job is to never be the reason a scan fails or a
 * stored relevance changes. Every path here — disabled, exhausted budget,
 * slow, erroring — resolves to `null` rather than throwing, because the
 * caller (`scan.ts`) spreads whatever comes back straight onto the row it is
 * about to insert.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createShadowBudget, isJevShadowEnabled, jevShadowScore } from './jev-shadow'
import { JevUnavailableError, type JevRelevanceResult } from './jev-relevance'

const TITLE = 'Streaming platform announces a new per-stream royalty floor'
const SUMMARY = 'The change follows sustained pressure from independent artists.'

function jevResult(overrides: Partial<JevRelevanceResult> = {}): JevRelevanceResult {
  return {
    score: 0.75,
    rung: 3,
    ambiguous: false,
    ambiguityProbability: 0.1,
    model: 'jev-1.13.0',
    costUsd: 0.00002,
    generationId: 'req-1',
    inputTokens: 500,
    outputTokens: 0,
    ...overrides,
  }
}

describe('isJevShadowEnabled', () => {
  const original = process.env.NEWSJACK_JEV_SHADOW_ENABLED

  afterEach(() => {
    if (original === undefined) delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
    else process.env.NEWSJACK_JEV_SHADOW_ENABLED = original
  })

  it('is off for anything other than the exact string "true"', () => {
    for (const value of [undefined, '', 'false', 'TRUE', '1', 'yes']) {
      if (value === undefined) delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
      else process.env.NEWSJACK_JEV_SHADOW_ENABLED = value
      expect(isJevShadowEnabled()).toBe(false)
    }
  })

  it('is on for exactly "true"', () => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'true'
    expect(isJevShadowEnabled()).toBe(true)
  })
})

describe('jevShadowScore', () => {
  const originalEnabled = process.env.NEWSJACK_JEV_SHADOW_ENABLED
  const originalTimeout = process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS

  beforeEach(() => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'true'
  })

  afterEach(() => {
    if (originalEnabled === undefined) delete process.env.NEWSJACK_JEV_SHADOW_ENABLED
    else process.env.NEWSJACK_JEV_SHADOW_ENABLED = originalEnabled
    if (originalTimeout === undefined) delete process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS
    else process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS = originalTimeout
    vi.useRealTimers()
  })

  it('returns null without calling Jev when the flag is off', async () => {
    process.env.NEWSJACK_JEV_SHADOW_ENABLED = 'false'
    const jevRelevance = vi.fn()
    const budget = createShadowBudget(10)

    const result = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })

    expect(result).toBeNull()
    expect(jevRelevance).not.toHaveBeenCalled()
  })

  it('maps a successful Jev result onto the four stored columns', async () => {
    const jevRelevance = vi.fn(async () => jevResult({ score: 0.75, ambiguous: true }))
    const budget = createShadowBudget(10)

    const result = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })

    expect(result).toMatchObject({
      jev_relevance: 0.75,
      jev_ambiguous: true,
      jev_model: 'jev-1.13.0',
      jev_cost_usd: 0.00002,
    })
    expect(typeof result?.jev_scored_at).toBe('string')
    expect(new Date(result!.jev_scored_at).toString()).not.toBe('Invalid Date')
  })

  it('returns null and never throws when Jev is unavailable', async () => {
    const jevRelevance = vi.fn(async () => {
      throw new JevUnavailableError('typesafe_rate_limited')
    })
    const budget = createShadowBudget(10)

    await expect(
      jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })
    ).resolves.toBeNull()
  })

  it('returns null and never throws on an unexpected error', async () => {
    const jevRelevance = vi.fn(async () => {
      throw new Error('boom')
    })
    const budget = createShadowBudget(10)

    await expect(
      jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })
    ).resolves.toBeNull()
  })

  it('gives up and returns null once the shadow timeout elapses', async () => {
    process.env.NEWSJACK_JEV_SHADOW_TIMEOUT_MS = '10'
    const jevRelevance = vi.fn(
      () =>
        new Promise<JevRelevanceResult>((resolve) => setTimeout(() => resolve(jevResult()), 5_000))
    )
    const budget = createShadowBudget(10)

    const result = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })

    expect(result).toBeNull()
  })

  it('stops calling Jev once the per-scan budget is exhausted', async () => {
    const jevRelevance = vi.fn(async () => jevResult())
    const budget = createShadowBudget(2)

    const first = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })
    const second = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })
    const third = await jevShadowScore(TITLE, SUMMARY, 'music', null, budget, { jevRelevance })

    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(third).toBeNull()
    expect(jevRelevance).toHaveBeenCalledTimes(2)
  })
})

describe('createShadowBudget', () => {
  it('defaults to a positive limit so a scan without config still bounds calls', () => {
    const budget = createShadowBudget()
    let consumed = 0
    while (budget.tryConsume() && consumed < 1000) consumed += 1
    expect(consumed).toBeGreaterThan(0)
    expect(consumed).toBeLessThan(1000)
  })
})
