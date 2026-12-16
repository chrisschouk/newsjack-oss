/**
 * The briefing email anti-slop enforcement.
 *
 * The refresh route has no test file today; this suite pins the three new
 * behaviours the enforcement adds, covering the shared gate's application to
 * the email path (the gate itself is tested in slop-gate.test.ts):
 *
 *   - the lead draft is repaired once when it trips the rules
 *   - a story whose angles trip the rules is regenerated once, and only that
 *     story; the best-scoring set wins; failure keeps the first set
 *   - cleaning/validation of parsed angles never drops a clean story
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/ai', () => ({
  completePrompt: vi.fn(),
}))

import { completePrompt } from '@/lib/ai'
import type { CompleteResult } from '@/lib/ai'
import {
  cleanAngles,
  angleSetScore,
  enforceLeadDraft,
  repairAngleSet,
} from '@/lib/briefings/drafting'
import { scoreSlop } from '@/lib/slop-score'

const mockedComplete = vi.mocked(completePrompt)

const ok = (text: string): CompleteResult => ({ text, model: 'mock', provider: 'openrouter' })

const CLEAN_TWITTER = { platform: 'twitter' as const, text: 'The label dropped the album a week early.' }
const CLEAN_LINKEDIN = { platform: 'linkedin' as const, text: 'A considered take on the early release.' }
const DIRTY_TWITTER = {
  platform: 'twitter' as const,
  text: "The real shift isn't about algorithms, it's about attention spans.",
}

beforeEach(() => {
  mockedComplete.mockReset()
})

describe('cleanAngles', () => {
  it('keeps valid angles and drops refusals, empties and unknowns', () => {
    const out = cleanAngles([
      CLEAN_TWITTER,
      CLEAN_LINKEDIN,
      { platform: 'twitter', text: '' },
      { platform: 'facebook', text: 'not a platform here' },
      { platform: 'linkedin', text: 'I cannot help with this as it may be fabricated news.' },
      { platform: null as unknown as 'twitter', text: 'null platform' },
    ] as never)
    expect(out).toEqual([CLEAN_TWITTER, CLEAN_LINKEDIN])
  })

  it('caps at three angles', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({
      platform: 'twitter' as const,
      text: `Angle number ${i}.`,
    }))
    expect(cleanAngles(many)).toHaveLength(3)
  })

  it('returns an empty array for a non-array input', () => {
    expect(cleanAngles(null as unknown as never)).toEqual([])
  })
})

describe('angleSetScore', () => {
  it('sums the individual angle scores', () => {
    const clean = angleSetScore([CLEAN_TWITTER, CLEAN_LINKEDIN])
    expect(clean).toBeGreaterThanOrEqual(0)
    expect(clean).toBeLessThan(3)
    const dirty = angleSetScore([DIRTY_TWITTER])
    expect(dirty).toBeGreaterThanOrEqual(3)
  })

  it('returns 0 for an empty set', () => {
    expect(angleSetScore([])).toBe(0)
  })
})

describe('enforceLeadDraft', () => {
  it('returns a clean draft untouched, with no repair call', async () => {
    mockedComplete.mockReset()
    const result = await enforceLeadDraft('A plain, factual post about the news.')
    expect(result).toBe('A plain, factual post about the news.')
    expect(mockedComplete).not.toHaveBeenCalled()
  })

  it('repairs a tripped draft once and returns the cleaner candidate', async () => {
    mockedComplete.mockResolvedValueOnce(ok('Attention spans moved on. The tools followed.'))
    const result = await enforceLeadDraft(DIRTY_TWITTER.text)
    expect(mockedComplete).toHaveBeenCalledTimes(1)
    expect(scoreSlop(result).score).toBeLessThan(scoreSlop(DIRTY_TWITTER.text).score)
  })

  it('keeps the draft when the repair call fails on the provider', async () => {
    mockedComplete.mockRejectedValueOnce(new Error('provider down'))
    const result = await enforceLeadDraft(DIRTY_TWITTER.text)
    expect(result).toBe(DIRTY_TWITTER.text)
  })

  it('never emits a longer-than-publishable repair', async () => {
    mockedComplete.mockResolvedValueOnce(ok('Short. '.repeat(500)))
    const result = await enforceLeadDraft(DIRTY_TWITTER.text)
    expect(result).toBe(DIRTY_TWITTER.text)
  })
})

describe('repairAngleSet', () => {
  it('skips the repair call entirely when every angle is clean', async () => {
    const out = await repairAngleSet({ title: 'Story', summary: '' }, [CLEAN_TWITTER, CLEAN_LINKEDIN])
    expect(out).toEqual([CLEAN_TWITTER, CLEAN_LINKEDIN])
    expect(mockedComplete).not.toHaveBeenCalled()
  })

  it('regenerates one story and takes the cleaner candidate set', async () => {
    mockedComplete.mockResolvedValueOnce(ok(JSON.stringify([CLEAN_TWITTER, CLEAN_LINKEDIN])))
    const out = await repairAngleSet({ title: 'Story', summary: '' }, [DIRTY_TWITTER])
    expect(mockedComplete).toHaveBeenCalledTimes(1)
    expect(out).toEqual([CLEAN_TWITTER, CLEAN_LINKEDIN])
    expect(angleSetScore(out)).toBeLessThan(angleSetScore([DIRTY_TWITTER]))
  })

  it('keeps the first set when the regeneration is malformed', async () => {
    mockedComplete.mockResolvedValueOnce(ok('not json at all'))
    const current = [DIRTY_TWITTER]
    const out = await repairAngleSet({ title: 'Story', summary: '' }, current)
    expect(out).toEqual(current)
  })

  it('keeps the first set when the regeneration scores worse', async () => {
    mockedComplete.mockResolvedValueOnce(
      ok(
        JSON.stringify([
          {
            platform: 'twitter',
            text: "It's not about the tools, it's not about the platforms, it's not about the timing.",
          },
        ])
      )
    )
    const current = [DIRTY_TWITTER]
    const out = await repairAngleSet({ title: 'Story', summary: '' }, current)
    expect(out).toEqual(current)
  })

  it('keeps the first set when the repair call errors', async () => {
    mockedComplete.mockRejectedValueOnce(new Error('provider down'))
    const current = [DIRTY_TWITTER]
    const out = await repairAngleSet({ title: 'Story', summary: '' }, current)
    expect(out).toEqual(current)
  })
})