import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  buildSubstancePrompt,
  parseSubstanceVerdict,
  substanceCheckEnabled,
  substanceJudge,
} from '@/lib/substance-check'

const draft =
  "Spotify cut 200 podcast jobs on Tuesday. San Francisco's playing the long game. Labels will notice."

describe('parseSubstanceVerdict', () => {
  it('turns quoted sentences into empty-sentence hits', () => {
    const hits = parseSubstanceVerdict(
      '{"empty": ["San Francisco\'s playing the long game."]}',
      draft
    )
    expect(hits).toEqual([
      {
        category: 'empty-sentence',
        evidence: "San Francisco's playing the long game.",
        weight: 4,
      },
    ])
  })

  it('drops a sentence the draft does not contain', () => {
    const hits = parseSubstanceVerdict('{"empty": ["The industry will never be the same."]}', draft)
    expect(hits).toEqual([])
  })

  it('matches across curly and straight apostrophes', () => {
    const hits = parseSubstanceVerdict(
      '{"empty": ["San Francisco’s playing the long game."]}',
      draft
    )
    expect(hits).toHaveLength(1)
  })

  it('reads JSON inside a code fence or with chatter around it', () => {
    const raw = 'Sure.\n```json\n{"empty": ["Labels will notice."]}\n```'
    expect(parseSubstanceVerdict(raw, draft)).toHaveLength(1)
  })

  it('returns nothing for malformed or empty replies', () => {
    expect(parseSubstanceVerdict('not json', draft)).toEqual([])
    expect(parseSubstanceVerdict('{"empty": "Labels will notice."}', draft)).toEqual([])
    expect(parseSubstanceVerdict('{"empty": []}', draft)).toEqual([])
  })

  it('caps the hits at three and ignores duplicates', () => {
    const many = 'One empty line. Two empty line. Three empty line. Four empty line.'
    const raw = JSON.stringify({
      empty: [
        'One empty line.',
        'One empty line.',
        'Two empty line.',
        'Three empty line.',
        'Four empty line.',
      ],
    })
    expect(parseSubstanceVerdict(raw, many).map((h) => h.evidence)).toEqual([
      'One empty line.',
      'Two empty line.',
      'Three empty line.',
    ])
  })
})

describe('buildSubstancePrompt', () => {
  it('includes the draft and asks for JSON only', () => {
    const prompt = buildSubstancePrompt(draft)
    expect(prompt).toContain(draft)
    expect(prompt).toContain('{"empty": [')
  })
})

describe('substanceCheckEnabled', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is off unless the flag is exactly 1', () => {
    vi.stubEnv('NEWSJACK_SUBSTANCE_CHECK', '')
    expect(substanceCheckEnabled()).toBe(false)
    vi.stubEnv('NEWSJACK_SUBSTANCE_CHECK', '1')
    expect(substanceCheckEnabled()).toBe(true)
  })
})

describe('substanceJudge', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('gives no judge while the flag is off, so no call is spent', () => {
    vi.stubEnv('NEWSJACK_SUBSTANCE_CHECK', '')
    const complete = vi.fn(async () => ({ text: '' }))
    expect(substanceJudge(complete)).toBeUndefined()
    expect(complete).not.toHaveBeenCalled()
  })

  it('calls the model at temperature 0 with only the judge prompt when on', async () => {
    vi.stubEnv('NEWSJACK_SUBSTANCE_CHECK', '1')
    const complete = vi.fn(async (_options: { prompt: string }) => ({ text: '{"empty": []}' }))
    const judge = substanceJudge(complete)
    await judge?.('judge this')
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: 'judge this', temperature: 0 })
    )
    expect(complete.mock.calls[0][0]).not.toHaveProperty('system')
  })
})
