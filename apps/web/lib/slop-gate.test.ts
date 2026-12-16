/**
 * The shared slop gate.
 *
 * The generator's suite already proves the end-to-end behaviour (a tripped
 * draft gets repaired, repair failures keep the draft). This suite pins the
 * gate's own contracts so the briefing email can rely on them without
 * re-proving the generator's whole path.
 */

import { describe, it, expect, vi } from 'vitest'
import { enforceSlopGate, describeGateResult } from '@/lib/slop-gate'
import { scoreSlop } from '@/lib/slop-score'
import { scrubSlop } from '@/lib/slop-scrub'

const polish = (t: string) => t.trim()
const noopCall = async (prompt: string) => ({ text: 'replacement copy that is clean' })

describe('enforceSlopGate', () => {
  it('returns a clean draft untouched, with no repair call', async () => {
    const call = vi.fn(noopCall)
    const result = await enforceSlopGate({
      draft: 'A plain, factual post about the news.',
      polish,
      maxChars: 2000,
      call,
      logLabel: 'test',
    })
    expect(result.text).toBe('A plain, factual post about the news.')
    expect(result.repaired).toBe(false)
    expect(result.repairAttempted).toBe(false)
    expect(call).not.toHaveBeenCalled()
  })

  it('runs exactly one repair call when scrub cannot clean the draft', async () => {
    // Tricolon / staccato fragments are not rewritten deterministically.
    const draft = 'Spotify has made its choice. Bold. Ruthless. Final. The podcast team is gone.'
    expect(scoreSlop(draft).score).toBeGreaterThanOrEqual(3)
    const call = vi.fn(async () => ({
      text: 'Spotify has made its choice and cut the podcast team for good.',
    }))
    const result = await enforceSlopGate({ draft, polish, maxChars: 2000, call, logLabel: 'test' })
    expect(call).toHaveBeenCalledTimes(1)
    expect(result.repairAttempted).toBe(true)
    expect(result.repaired).toBe(true)
    expect(result.text).toBe('Spotify has made its choice and cut the podcast team for good.')
    expect(result.result.score).toBeLessThan(scoreSlop(draft).score)
  })

  it('scrubs hashtags and banned words without calling the LLM', async () => {
    const draft =
      "Here's the thing: we should delve into sync payouts carefully for every indie campaign this quarter. #MusicIndustry"
    expect(scoreSlop(draft).score).toBeGreaterThanOrEqual(3)
    const call = vi.fn(noopCall)
    const result = await enforceSlopGate({
      draft,
      polish: (t) => scrubSlop(t, { hashtags: false }),
      maxChars: 2000,
      call,
      logLabel: 'test',
      scrub: { hashtags: false },
    })
    expect(call).not.toHaveBeenCalled()
    expect(result.repairAttempted).toBe(false)
    expect(result.scrubbed).toBe(true)
    expect(result.text).not.toContain('#')
    expect(result.text.toLowerCase()).not.toContain('delve')
    expect(result.text.toLowerCase()).not.toMatch(/here's the thing/)
    expect(result.stillDirty).toBe(false)
  })

  it('scrubs Astra-shaped split negation without an LLM call', async () => {
    const draft =
      "OpenAI's calling GPT-6 Astra the smartest model on Earth. We're not chatting with a bot anymore. We're hiring one."
    const call = vi.fn(noopCall)
    const result = await enforceSlopGate({
      draft,
      polish: (t) => scrubSlop(t),
      maxChars: 2000,
      call,
      logLabel: 'test',
    })
    expect(call).not.toHaveBeenCalled()
    expect(result.scrubbed).toBe(true)
    expect(result.text).not.toMatch(/We're not chatting/i)
    expect(result.stillDirty).toBe(false)
  })

  it('sets stillDirty when nothing can clean the draft', async () => {
    const draft = 'Spotify has made its choice. Bold. Ruthless. Final. The podcast team is gone.'
    const call = vi.fn(async () => ({ text: draft }))
    const result = await enforceSlopGate({ draft, polish, maxChars: 2000, call, logLabel: 'test' })
    expect(result.stillDirty).toBe(true)
    expect(result.repaired).toBe(false)
  })

  it('never ships a repair that scores worse than the draft', async () => {
    const draft = "The real shift isn't about algorithms, it's about attention spans."
    // The "repair" is worse slop than the draft — gate must keep the draft.
    const call = vi.fn(async () => ({
      text: "It's not about the tools, it's not about the platforms, it's not about the timing — it's about the attention economy, plain and simple.",
    }))
    const result = await enforceSlopGate({ draft, polish, maxChars: 2000, call, logLabel: 'test' })
    expect(result.repaired).toBe(false)
    expect(result.text).toBe(draft)
  })

  it('discards a repair candidate that is not publishable even when it scores better', async () => {
    const draft = "The real shift isn't about algorithms, it's about attention spans."
    // Clean but way too long for the budget.
    const call = vi.fn(async () => ({
      text: 'Short. '.repeat(500),
    }))
    const result = await enforceSlopGate({ draft, polish, maxChars: 200, call, logLabel: 'test' })
    expect(result.repaired).toBe(false)
    expect(result.text).toBe(draft)
  })

  it('keeps the draft when the repair call throws', async () => {
    const draft = "The real shift isn't about algorithms, it's about attention spans."
    const call = vi.fn(async () => {
      throw new Error('provider down')
    })
    const result = await enforceSlopGate({ draft, polish, maxChars: 2000, call, logLabel: 'test' })
    expect(result.repaired).toBe(false)
    expect(result.text).toBe(draft)
    expect(result.result.score).toBe(scoreSlop(draft).score)
  })

  it('applies the polish function to the repair candidate before scoring', async () => {
    const draft = "The real shift isn't about algorithms, it's about attention spans."
    const trailingBait = '  #music  '
    // Long enough to clear MIN_PUBLISHABLE_CHARS. A ten-character candidate
    // used to pass here, which was the hole: nothing that short can trip a slop
    // rule, so it scored zero and beat every draft it was compared against.
    const clean = 'Spotify has cut its podcast team by a fifth.'
    const call = vi.fn(async () => ({ text: `${clean}${trailingBait}` }))
    const trimPolish = (t: string) => t.replace(trailingBait, '').trim()
    const result = await enforceSlopGate({
      draft,
      polish: trimPolish,
      maxChars: 2000,
      call,
      logLabel: 'test',
    })
    expect(result.text).toBe(clean)
  })
})

describe('enforceSlopGate substance check', () => {
  const draft = "Spotify cut 200 podcast jobs on Tuesday. San Francisco's playing the long game."
  const flagged = async () => ({ text: '{"empty": ["San Francisco\'s playing the long game."]}' })

  it('sends a draft the word checks pass to the repair when the judge finds an empty sentence', async () => {
    expect(scoreSlop(draft).score).toBe(0)
    const call = vi.fn(async (_prompt: string) => ({
      text: 'Spotify cut 200 podcast jobs on Tuesday.',
    }))
    const result = await enforceSlopGate({
      draft,
      polish,
      maxChars: 2000,
      call,
      substance: vi.fn(flagged),
      logLabel: 'test',
    })
    expect(call).toHaveBeenCalledTimes(1)
    expect(call.mock.calls[0][0]).toContain("San Francisco's playing the long game.")
    expect(result.repaired).toBe(true)
    expect(result.text).toBe('Spotify cut 200 podcast jobs on Tuesday.')
    expect(result.stillDirty).toBe(false)
  })

  it('leaves a draft alone when the judge finds nothing', async () => {
    const call = vi.fn(noopCall)
    const result = await enforceSlopGate({
      draft,
      polish,
      maxChars: 2000,
      call,
      substance: async () => ({ text: '{"empty": []}' }),
      logLabel: 'test',
    })
    expect(call).not.toHaveBeenCalled()
    expect(result.text).toBe(draft)
  })

  it('keeps the draft and reports it dirty when the repair call fails', async () => {
    const result = await enforceSlopGate({
      draft,
      polish,
      maxChars: 2000,
      call: async () => {
        throw new Error('provider down')
      },
      substance: flagged,
      logLabel: 'test',
    })
    expect(result.text).toBe(draft)
    expect(result.stillDirty).toBe(true)
    expect(result.result.hits.map((h) => h.category)).toContain('empty-sentence')
  })

  it('skips the check when the judge call fails', async () => {
    const call = vi.fn(noopCall)
    const result = await enforceSlopGate({
      draft,
      polish,
      maxChars: 2000,
      call,
      substance: async () => {
        throw new Error('provider down')
      },
      logLabel: 'test',
    })
    expect(call).not.toHaveBeenCalled()
    expect(result.text).toBe(draft)
  })
})

describe('describeGateResult', () => {
  it('renders score and repair state for log lines', () => {
    const clean = scoreSlop('A plain factual post.')
    expect(describeGateResult(clean, false)).toContain('score 0')
    const dirty = scoreSlop("The real shift isn't about algorithms, it's about attention spans.")
    expect(describeGateResult(dirty, true)).toContain('repaired')
  })
})
