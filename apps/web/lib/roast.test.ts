import { describe, it, expect } from 'vitest'
import {
  buildRoastPrompt,
  parseRoastResponse,
  describeRoastError,
  computeOverallScore,
  clampDimensionScore,
  clampOverallScore,
  runRoast,
  DIMENSION_WEIGHTS,
  DIMENSION_KEYS,
  ROAST_POST_MAX_LENGTH,
  type RoastResult,
  type RoastCompletion,
} from './roast'
import { ProviderError } from './ai'

function validResult(): RoastResult {
  return {
    overall_score: 72,
    scores: {
      hook: { score: 8, comment: 'strong' },
      brevity: { score: 7, comment: 'ok' },
      platform_fit: { score: 6, comment: 'fine' },
      voice: { score: 9, comment: 'distinct' },
      trend_timeliness: { score: 5, comment: 'late' },
    },
    timeliness: {
      status: 'fresh',
      matched_story: 'A story',
      peaking_story: null,
      comment: 'good runway',
    },
    verdict: 'Solid but improvable.',
    rewrite: 'A sharper post.',
  }
}

describe('buildRoastPrompt', () => {
  it('includes platform-specific rules for twitter', () => {
    const { user } = buildRoastPrompt('hello', 'twitter', [])
    expect(user).toContain('280-character')
  })

  it('includes platform-specific rules for linkedin', () => {
    const { user } = buildRoastPrompt('hello', 'linkedin', [])
    expect(user).toContain('LinkedIn')
    expect(user).toContain('before the fold')
  })

  it('embeds the draft post verbatim between delimiters', () => {
    const { user } = buildRoastPrompt('my draft text', 'twitter', [])
    expect(user).toContain('my draft text')
    expect(user).toContain('<<<')
    expect(user).toContain('>>>')
  })

  it('falls back to a no-feed instruction when there are no trend stories', () => {
    const { user } = buildRoastPrompt('x', 'twitter', [])
    expect(user).toContain('No story feed available right now')
  })

  it('formats supplied trend stories into a numbered list', () => {
    const { user } = buildRoastPrompt('x', 'twitter', [
      {
        title: 'Big News',
        summary: 'something happened',
        source: 'MBW',
        url: null,
        detectedAt: null,
        relevance: 0.9,
      },
    ])
    expect(user).toContain('1. Big News')
    expect(user).toContain('MBW')
    expect(user).toContain('something happened')
  })

  it('returns a non-empty system prompt', () => {
    const { system } = buildRoastPrompt('x', 'twitter', [])
    expect(system.length).toBeGreaterThan(0)
    expect(system).toContain('British English')
  })
})

describe('parseRoastResponse', () => {
  it('parses a bare JSON object', () => {
    const out = parseRoastResponse(JSON.stringify(validResult()))
    expect(out.scores.hook.score).toBe(8)
  })

  it('derives overall_score from the dimensions, ignoring the model figure', () => {
    const r = validResult()
    r.overall_score = 5 // model figure is discarded in favour of the weighted aggregate
    const out = parseRoastResponse(JSON.stringify(r))
    expect(out.overall_score).toBe(computeOverallScore(validResult().scores))
    expect(out.overall_score).toBe(71)
  })

  it('strips ```json code fences', () => {
    const out = parseRoastResponse('```json\n' + JSON.stringify(validResult()) + '\n```')
    expect(out.verdict).toBe('Solid but improvable.')
  })

  it('extracts a JSON object embedded in surrounding prose', () => {
    const out = parseRoastResponse('Here you go: ' + JSON.stringify(validResult()) + ' done!')
    expect(out.verdict).toBe('Solid but improvable.')
    expect(out.scores.hook.score).toBe(8)
  })

  it('clamps dimension scores into the 0-10 range and rounds', () => {
    const r = validResult()
    r.scores.hook.score = 14
    r.scores.brevity.score = -3
    r.scores.voice.score = 7.6
    const out = parseRoastResponse(JSON.stringify(r))
    expect(out.scores.hook.score).toBe(10)
    expect(out.scores.brevity.score).toBe(0)
    expect(out.scores.voice.score).toBe(8)
  })

  it('caps the derived overall at 100 when every dimension is maxed', () => {
    const r = validResult()
    for (const key of Object.keys(r.scores) as (keyof RoastResult['scores'])[]) {
      r.scores[key].score = 10
    }
    expect(parseRoastResponse(JSON.stringify(r)).overall_score).toBe(100)
  })

  it('coerces an invalid timeliness status to off-cycle', () => {
    const r = validResult()
    ;(r.timeliness as { status: string }).status = 'bogus'
    const out = parseRoastResponse(JSON.stringify(r))
    expect(out.timeliness.status).toBe('off-cycle')
    expect(out.timeliness.matched_story).toBeNull()
  })

  it('defaults a missing rewrite to an empty string', () => {
    const r = validResult() as Partial<RoastResult>
    delete r.rewrite
    const out = parseRoastResponse(JSON.stringify(r))
    expect(out.rewrite).toBe('')
  })

  it('throws when there is no JSON object', () => {
    expect(() => parseRoastResponse('no json here')).toThrow(/No JSON object/)
  })

  it('throws when required fields are missing', () => {
    expect(() => parseRoastResponse('{"foo": 1}')).toThrow(/missing required/)
  })

  it('throws when a dimension score is missing', () => {
    const r = validResult() as RoastResult
    delete (r.scores as Record<string, unknown>).trend_timeliness
    expect(() => parseRoastResponse(JSON.stringify(r))).toThrow(/scores\.trend_timeliness/)
  })
})

describe('describeRoastError', () => {
  it('maps a generic Error to a 500', () => {
    const info = describeRoastError(new Error('boom'))
    expect(info.status).toBe(500)
    expect(info.clientMessage).toBe('Failed to roast post')
    expect(info.logDetail).toContain('boom')
  })

  it('stringifies a non-Error value for the log detail', () => {
    const info = describeRoastError('plain string')
    expect(info.status).toBe(500)
    expect(info.logDetail).toBe('plain string')
  })

  // OpenRouter is the primary provider, so its failures must map the same way
  // Anthropic's always have — a rate limit is a 503, not a hard 500.
  it('maps an OpenRouter rate limit to a 503 with the retry message', () => {
    const info = describeRoastError(new ProviderError(429, 'openrouter', 'rate limited'))
    expect(info.status).toBe(503)
    expect(info.clientMessage).toContain('temporarily unavailable')
    expect(info.logDetail).toContain('openrouter ProviderError status=429')
  })

  it('maps an OpenRouter auth failure to a 503', () => {
    expect(describeRoastError(new ProviderError(401, 'openrouter', 'bad key')).status).toBe(503)
  })

  it('maps any other OpenRouter status to a 502', () => {
    const info = describeRoastError(new ProviderError(500, 'openrouter', 'upstream blew up'))
    expect(info.status).toBe(502)
    expect(info.clientMessage).toBe('Failed to roast post')
  })
})

describe('clampDimensionScore', () => {
  it('rounds to the nearest integer', () => {
    expect(clampDimensionScore(7.4)).toBe(7)
    expect(clampDimensionScore(7.6)).toBe(8)
  })

  it('clamps to the 0-10 range', () => {
    expect(clampDimensionScore(14)).toBe(10)
    expect(clampDimensionScore(-3)).toBe(0)
  })

  it('treats non-finite or non-numeric input as 0', () => {
    expect(clampDimensionScore(NaN)).toBe(0)
    expect(clampDimensionScore(Infinity)).toBe(0)
    expect(clampDimensionScore(undefined)).toBe(0)
    expect(clampDimensionScore('9')).toBe(0)
    expect(clampDimensionScore(null)).toBe(0)
  })
})

describe('clampOverallScore', () => {
  it('rounds and clamps to the 0-100 range', () => {
    expect(clampOverallScore(70.5)).toBe(71)
    expect(clampOverallScore(150)).toBe(100)
    expect(clampOverallScore(-20)).toBe(0)
  })

  it('treats garbage input as 0', () => {
    expect(clampOverallScore(NaN)).toBe(0)
    expect(clampOverallScore(undefined)).toBe(0)
  })
})

describe('computeOverallScore', () => {
  it('weights the dimensions and projects onto 0-100', () => {
    // hook .30, trend .25, voice .20, platform_fit .15, brevity .10
    const scores = {
      hook: { score: 8 },
      brevity: { score: 7 },
      platform_fit: { score: 6 },
      voice: { score: 9 },
      trend_timeliness: { score: 5 },
    }
    // 8*.30 + 7*.10 + 6*.15 + 9*.20 + 5*.25 = 7.05 -> *10 -> 70.5 -> 71
    expect(computeOverallScore(scores)).toBe(71)
  })

  it('returns 100 when every dimension is maxed and 0 when all are floored', () => {
    const max = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, { score: 10 }]))
    const min = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, { score: 0 }]))
    expect(computeOverallScore(max)).toBe(100)
    expect(computeOverallScore(min)).toBe(0)
  })

  it('weights the hook more heavily than brevity', () => {
    const strongHook = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, { score: 0 }]))
    strongHook.hook = { score: 10 }
    const strongBrevity = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, { score: 0 }]))
    strongBrevity.brevity = { score: 10 }
    expect(computeOverallScore(strongHook)).toBeGreaterThan(computeOverallScore(strongBrevity))
    expect(computeOverallScore(strongHook)).toBe(30) // 10 * 0.30 * 10
    expect(computeOverallScore(strongBrevity)).toBe(10) // 10 * 0.10 * 10
  })

  it('treats missing dimensions as 0 rather than throwing (empty/garbage input)', () => {
    expect(computeOverallScore({})).toBe(0)
    // a partial object only credits the dimensions that are present
    expect(computeOverallScore({ hook: { score: 10 } })).toBe(30)
    // garbage dimension values do not blow up the aggregate
    expect(
      computeOverallScore({
        hook: { score: 'lots' as unknown as number },
        voice: { score: NaN },
      })
    ).toBe(0)
  })

  it('has weights that sum to 1', () => {
    const total = Object.values(DIMENSION_WEIGHTS).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(1, 10)
  })
})

/** Minimal completion stub: resolves to a fixed block of model text. */
function stubCompletion(text: string): RoastCompletion {
  return async () => ({ text, model: 'stub-model', provider: 'openrouter' })
}

describe('runRoast (LLM stubbed at the boundary)', () => {
  it('post-processes a fixed model response into a derived, clamped result', async () => {
    const model = {
      overall_score: 3, // model figure is discarded
      scores: {
        hook: { score: 12, comment: 'a' }, // clamps to 10
        brevity: { score: 7, comment: 'b' },
        platform_fit: { score: 6, comment: 'c' },
        voice: { score: 9, comment: 'd' },
        trend_timeliness: { score: 5, comment: 'e' },
      },
      timeliness: { status: 'fresh', matched_story: null, peaking_story: null, comment: 'x' },
      verdict: 'v',
      rewrite: 'r',
    }
    const out = await runRoast('sys', 'usr', stubCompletion(JSON.stringify(model)))
    expect(out.scores.hook.score).toBe(10)
    expect(out.overall_score).toBe(computeOverallScore(out.scores))
  })

  it('recovers from a model response wrapped in prose on the second attempt shape', async () => {
    const model = JSON.stringify(validResult())
    const out = await runRoast(
      's',
      'u',
      stubCompletion('Sure! ```json\n' + model + '\n``` hope that helps')
    )
    expect(out.verdict).toBe('Solid but improvable.')
  })

  it('throws when the model returns no usable text at all', async () => {
    await expect(runRoast('s', 'u', stubCompletion(''))).rejects.toThrow()
  })

  it('retries once on a parse failure', async () => {
    let calls = 0
    const flaky: RoastCompletion = async () => {
      calls += 1
      return {
        text: calls === 1 ? 'not json at all' : JSON.stringify(validResult()),
        model: 'stub-model',
        provider: 'openrouter',
      }
    }
    const out = await runRoast('s', 'u', flaky)
    expect(calls).toBe(2)
    expect(out.verdict).toBe('Solid but improvable.')
  })

  it('does not retry an OpenRouter rate limit — a second call would just burn quota', async () => {
    let calls = 0
    const rateLimited: RoastCompletion = async () => {
      calls += 1
      throw new ProviderError(429, 'openrouter', 'rate limited')
    }
    await expect(runRoast('s', 'u', rateLimited)).rejects.toThrow('rate limited')
    expect(calls).toBe(1)
  })
})

describe('ROAST_POST_MAX_LENGTH', () => {
  it('is the documented 3000-character ceiling', () => {
    expect(ROAST_POST_MAX_LENGTH).toBe(3000)
  })
})
