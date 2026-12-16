/**
 * `jevRelevance` against TypeSafe's direct API (`POST /v1/systemone`), stubbed.
 *
 * Covers the shape this file maps to and from since the move off the Vercel AI
 * Gateway on 28 Sep 2026: `score`/`noul` questions in, `x-typesafe-request-id`
 * header and `usage.input_tokens` out, cost computed locally at $42/1e9 input
 * tokens rather than read from a gateway-reported field.
 *
 * No network and no key: `fetch` is stubbed.
 */

import { describe, it, expect, vi } from 'vitest'
import { jevRelevance, JevUnavailableError, RELEVANCE_RUNGS, JEV_MODEL } from './jev-relevance'

function stubFetch(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): typeof fetch {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      })
  ) as unknown as typeof fetch
}

const TITLE = 'Streaming platform announces a new per-stream royalty floor'
const SUMMARY = 'The change follows sustained pressure from independent artists.'

describe('jevRelevance', () => {
  it('sends the direct API shape: model, state and score/noul questions', async () => {
    let sentBody: Record<string, unknown> = {}
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      sentBody = JSON.parse(init!.body as string)
      return new Response(
        JSON.stringify({
          model: JEV_MODEL,
          answers: {
            relevance: { type: 'score', score: 3 },
            ambiguous: { type: 'noul', noul: 0.1 },
          },
          usage: { input_tokens: 500, output_tokens: 0 },
        }),
        { status: 200, headers: { 'x-typesafe-request-id': 'req-1' } }
      )
    }) as unknown as typeof fetch

    await jevRelevance(TITLE, SUMMARY, 'music', null, { apiKey: 'test-key', fetch: fetchImpl })

    expect(sentBody.model).toBe(JEV_MODEL)
    expect(sentBody.state).toEqual({ title: TITLE, summary: SUMMARY, industry: 'music' })
    const questions = sentBody.questions as Record<string, { type: string; criteria: unknown }>
    expect(questions.relevance.type).toBe('score')
    expect(questions.relevance.criteria).toEqual([...RELEVANCE_RUNGS])
    expect(questions.ambiguous.type).toBe('noul')
  })

  it('normalises the returned rung to a 0-1 score and reads the request id', async () => {
    const fetchImpl = stubFetch(
      200,
      {
        model: JEV_MODEL,
        answers: {
          relevance: { type: 'score', score: 4 },
          ambiguous: { type: 'noul', noul: 0.2 },
        },
        usage: { input_tokens: 100, output_tokens: 0 },
      },
      { 'x-typesafe-request-id': 'req-abc' }
    )

    const result = await jevRelevance(TITLE, SUMMARY, 'music', null, {
      apiKey: 'test-key',
      fetch: fetchImpl,
    })

    expect(result.rung).toBe(4)
    expect(result.score).toBe(1)
    expect(result.ambiguous).toBe(false)
    expect(result.generationId).toBe('req-abc')
  })

  it('treats a noul reading at or above 0.5 as ambiguous', async () => {
    const fetchImpl = stubFetch(200, {
      model: JEV_MODEL,
      answers: {
        relevance: { type: 'score', score: 0 },
        ambiguous: { type: 'noul', noul: 0.5 },
      },
      usage: { input_tokens: 100, output_tokens: 0 },
    })

    const result = await jevRelevance(TITLE, SUMMARY, 'music', null, {
      apiKey: 'test-key',
      fetch: fetchImpl,
    })

    expect(result.ambiguous).toBe(true)
    expect(result.ambiguityProbability).toBe(0.5)
  })

  it('computes cost from input tokens at $42 per billion, output free', async () => {
    const fetchImpl = stubFetch(200, {
      model: JEV_MODEL,
      answers: {
        relevance: { type: 'score', score: 2 },
        ambiguous: { type: 'noul', noul: 0 },
      },
      usage: { input_tokens: 1_000_000, output_tokens: 5_000 },
    })

    const result = await jevRelevance(TITLE, SUMMARY, 'music', null, {
      apiKey: 'test-key',
      fetch: fetchImpl,
    })

    expect(result.inputTokens).toBe(1_000_000)
    expect(result.outputTokens).toBe(5_000)
    // (1_000_000 * 42) / 1e9
    expect(result.costUsd).toBeCloseTo(0.042, 10)
  })

  it('reports cost as null when usage is not reported', async () => {
    const fetchImpl = stubFetch(200, {
      model: JEV_MODEL,
      answers: {
        relevance: { type: 'score', score: 1 },
        ambiguous: { type: 'noul', noul: 0 },
      },
    })

    const result = await jevRelevance(TITLE, SUMMARY, 'music', null, {
      apiKey: 'test-key',
      fetch: fetchImpl,
    })

    expect(result.costUsd).toBeNull()
    expect(result.inputTokens).toBeNull()
  })

  it.each([
    [429, 'typesafe_rate_limited'],
    [401, 'typesafe_unauthorized'],
    [422, 'typesafe_unprocessable'],
    [529, 'typesafe_overloaded'],
    [500, 'typesafe_http_500'],
  ])('maps HTTP %i to %s', async (status, code) => {
    const fetchImpl = stubFetch(status, { error: 'nope' })
    await expect(
      jevRelevance(TITLE, SUMMARY, 'music', null, { apiKey: 'test-key', fetch: fetchImpl })
    ).rejects.toMatchObject({ code })
  })

  it('throws rather than guessing when the relevance score is missing', async () => {
    const fetchImpl = stubFetch(200, {
      model: JEV_MODEL,
      answers: { ambiguous: { type: 'noul', noul: 0 } },
      usage: { input_tokens: 10 },
    })
    await expect(
      jevRelevance(TITLE, SUMMARY, 'music', null, { apiKey: 'test-key', fetch: fetchImpl })
    ).rejects.toBeInstanceOf(JevUnavailableError)
  })

  it('throws when no key is available, without making a call', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch
    const previous = process.env.TYPESAFE_API_KEY
    delete process.env.TYPESAFE_API_KEY
    try {
      await expect(
        jevRelevance(TITLE, SUMMARY, 'music', null, { fetch: fetchImpl })
      ).rejects.toMatchObject({ code: 'typesafe_key_unavailable' })
      expect(fetchImpl).not.toHaveBeenCalled()
    } finally {
      if (previous !== undefined) process.env.TYPESAFE_API_KEY = previous
    }
  })

  it('never throws the raw fetch error, which can carry the key', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('socket hang up: Bearer secret-key-value')
    }) as unknown as typeof fetch

    await expect(
      jevRelevance(TITLE, SUMMARY, 'music', null, { apiKey: 'test-key', fetch: fetchImpl })
    ).rejects.toMatchObject({ code: 'typesafe_request_failed' })
  })
})
