import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  completePrompt,
  configuredModels,
  describeAiError,
  probeModels,
  parseOpenRouterUsage,
  buildOpenRouterRequestBody,
  AllModelsFailedError,
  ProviderError,
  DEFAULT_PRIMARY_MODEL,
  DEFAULT_FALLBACK_MODELS,
  type AiDeps,
} from './ai'

const MANAGED_ENV = [
  'OPENROUTER_API_KEY',
  'OPENROUTER_MODEL',
  'OPENROUTER_FALLBACK_MODELS',
  'AI_ATTEMPTS_PER_MODEL',
] as const
const originalEnv = { ...process.env }

/** An OpenRouter success body. */
function okResponse(
  text = 'a generated post',
  model = DEFAULT_PRIMARY_MODEL,
  usage?: Record<string, unknown>
) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{ message: { content: text } }],
      model,
      ...(usage ? { usage } : {}),
    }),
    text: async () => '',
  } as unknown as Response
}

function errorResponse(status: number, body: string) {
  return {
    ok: false,
    status,
    json: async () => ({}),
    text: async () => body,
  } as unknown as Response
}

// The exact body OpenRouter returned when the monthly cap was hit on
// 7 Aug 2026, which is the failure this whole module exists to survive.
const KEY_LIMIT_BODY =
  '{"error":{"message":"Key limit exceeded (monthly limit). Manage it using https://openrouter.ai/workspaces/default/keys/abc","code":403}}'

// What OpenRouter answers for a retired slug. Verified against the live API on
// 1 Sep 2026: a 400, not a 404, so the body has to be read.
const RETIRED_SLUG_BODY =
  '{"error":{"message":"inclusionai/ling-2.6-flash is not a valid model ID","code":400}}'

function deps(overrides: Partial<AiDeps> = {}): AiDeps {
  return { sleep: async () => {}, ...overrides }
}

type FetchMock = { mock: { calls: unknown[][] } }

/** The JSON body of the nth call to OpenRouter. */
function bodyOf(fetchImpl: FetchMock, index = 0): Record<string, unknown> {
  const init = fetchImpl.mock.calls[index]?.[1] as RequestInit | undefined
  return JSON.parse((init?.body as string) ?? '{}')
}

/** The model each call actually asked for, in order. */
function modelsCalled(fetchImpl: FetchMock): string[] {
  return fetchImpl.mock.calls.map((_, i) => bodyOf(fetchImpl, i).model as string)
}

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = 'or-test-key'
  delete process.env.OPENROUTER_MODEL
  delete process.env.OPENROUTER_FALLBACK_MODELS
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  for (const key of MANAGED_ENV) delete process.env[key]
  Object.assign(process.env, originalEnv)
  vi.restoreAllMocks()
})

describe('configuredModels', () => {
  it('defaults to the approved pair, DeepSeek then GLM', () => {
    expect(configuredModels()).toEqual([DEFAULT_PRIMARY_MODEL, ...DEFAULT_FALLBACK_MODELS])
    expect(configuredModels()).toEqual(['deepseek/deepseek-v4.1-flash', '~z-ai/glm-flash-latest'])
  })

  it('falls back to a different family, so a DeepSeek-wide outage is covered', () => {
    expect(DEFAULT_FALLBACK_MODELS[0].split('/')[0]).not.toBe(DEFAULT_PRIMARY_MODEL.split('/')[0])
  })

  it('takes the primary from OPENROUTER_MODEL', () => {
    process.env.OPENROUTER_MODEL = 'z-ai/glm-4.7-flash'
    expect(configuredModels()[0]).toBe('z-ai/glm-4.7-flash')
  })

  it('takes the fallbacks from OPENROUTER_FALLBACK_MODELS', () => {
    process.env.OPENROUTER_FALLBACK_MODELS = 'a/one, b/two'
    expect(configuredModels()).toEqual([DEFAULT_PRIMARY_MODEL, 'a/one', 'b/two'])
  })

  it('never lists the primary twice', () => {
    process.env.OPENROUTER_MODEL = 'a/one'
    process.env.OPENROUTER_FALLBACK_MODELS = 'a/one, b/two'
    expect(configuredModels()).toEqual(['a/one', 'b/two'])
  })

  it('allows an empty fallback list', () => {
    process.env.OPENROUTER_FALLBACK_MODELS = ''
    expect(configuredModels()).toEqual([DEFAULT_PRIMARY_MODEL])
  })

  it('is empty when there is no key', () => {
    delete process.env.OPENROUTER_API_KEY
    expect(configuredModels()).toEqual([])
  })
})

describe('the request OpenRouter receives', () => {
  it('turns reasoning off', async () => {
    // Load-bearing, not a preference. The DeepSeek Flash family draw reasoning
    // tokens from max_tokens: with reasoning on, a real generation prompt spent
    // all 1024 of them thinking and returned an empty string. Every generation
    // would have failed over and then 502'd.
    const fetchImpl = vi.fn(async () => okResponse())
    await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(bodyOf(fetchImpl).reasoning).toEqual({ enabled: false })
  })

  it('sends the system prompt and dial settings through', async () => {
    const fetchImpl = vi.fn(async () => okResponse())
    await completePrompt(
      { prompt: 'hi', system: 'house voice', maxTokens: 320, temperature: 0.4 },
      deps({ fetchImpl })
    )

    const body = bodyOf(fetchImpl)
    expect((body.messages as Array<unknown>)[0]).toEqual({ role: 'system', content: 'house voice' })
    expect((body.messages as Array<unknown>)[1]).toEqual({ role: 'user', content: 'hi' })
    expect(body.max_tokens).toBe(320)
    expect(body.temperature).toBe(0.4)
  })

  it('puts the system message ahead of the user message for cache hits', () => {
    const body = JSON.parse(
      buildOpenRouterRequestBody({
        model: DEFAULT_PRIMARY_MODEL,
        system: 'stable',
        prompt: 'varies',
      })
    )
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual(['system', 'user'])
  })

  it('forwards session_id for sticky provider routing', async () => {
    const fetchImpl = vi.fn(async () => okResponse())
    await completePrompt({ prompt: 'hi', sessionId: 'nj-gen:user-1' }, deps({ fetchImpl }))
    expect(bodyOf(fetchImpl).session_id).toBe('nj-gen:user-1')
  })

  it('records billing-split usage from the provider response', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const fetchImpl = vi.fn(async () =>
      okResponse('a generated post', DEFAULT_PRIMARY_MODEL, {
        prompt_tokens: 900,
        completion_tokens: 120,
        prompt_tokens_details: { cached_tokens: 700, cache_write_tokens: 50 },
      })
    )
    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))
    expect(result.usage).toEqual({
      promptTokens: 900,
      completionTokens: 120,
      cachedTokens: 700,
      cacheWriteTokens: 50,
    })
    expect(info).toHaveBeenCalledWith(expect.stringContaining('cached=700'))
  })
})

describe('parseOpenRouterUsage', () => {
  it('returns undefined when usage is missing', () => {
    expect(parseOpenRouterUsage({ choices: [] })).toBeUndefined()
  })

  it('defaults missing cache fields to zero', () => {
    expect(parseOpenRouterUsage({ usage: { prompt_tokens: 10, completion_tokens: 2 } })).toEqual({
      promptTokens: 10,
      completionTokens: 2,
      cachedTokens: 0,
      cacheWriteTokens: 0,
    })
  })
})

describe('completePrompt failover', () => {
  it('returns the primary completion when it works', async () => {
    const fetchImpl = vi.fn(async () => okResponse())
    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(result.provider).toBe('openrouter')
    expect(result.text).toBe('a generated post')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('moves to the fallback model when the primary slug has been retired', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(400, RETIRED_SLUG_BODY))
      .mockResolvedValueOnce(okResponse('fallback post', DEFAULT_FALLBACK_MODELS[0]))

    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(result.text).toBe('fallback post')
    // A retired slug is terminal for that rung, so it is not retried first.
    expect(modelsCalled(fetchImpl)).toEqual([DEFAULT_PRIMARY_MODEL, DEFAULT_FALLBACK_MODELS[0]])
  })

  it('retries a rate limit once before moving down the chain', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(429, 'rate limited'))
      .mockResolvedValueOnce(okResponse())

    await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(modelsCalled(fetchImpl)).toEqual([DEFAULT_PRIMARY_MODEL, DEFAULT_PRIMARY_MODEL])
  })

  it('moves to the fallback after exhausting retries on a gateway error', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(503, 'worker exceeded resource limits'))
      .mockResolvedValueOnce(errorResponse(503, 'worker exceeded resource limits'))
      .mockResolvedValueOnce(okResponse('fallback post'))

    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(result.text).toBe('fallback post')
    expect(modelsCalled(fetchImpl)).toEqual([
      DEFAULT_PRIMARY_MODEL,
      DEFAULT_PRIMARY_MODEL,
      DEFAULT_FALLBACK_MODELS[0],
    ])
  })

  it('moves down the chain when the network call throws', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValueOnce(okResponse('fallback post'))

    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))
    expect(result.text).toBe('fallback post')
  })

  it('treats an empty completion as a failure and moves down the chain', async () => {
    // This is what a reasoning model returns when thinking ate the budget.
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(okResponse(''))
      .mockResolvedValueOnce(okResponse(''))
      .mockResolvedValueOnce(okResponse('fallback post'))

    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))
    expect(result.text).toBe('fallback post')
  })

  it('stops the whole chain when the key is out of credit', async () => {
    // Every rung rides the same key, so a second model cannot help. Trying it
    // would only spend a user's latency to fail the same way.
    const fetchImpl = vi.fn(async () => errorResponse(403, KEY_LIMIT_BODY))

    const error = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl })).catch((e) => e)

    expect(error).toBeInstanceOf(AllModelsFailedError)
    expect(error.reason).toBe('credit')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('stops the whole chain when the key is rejected', async () => {
    const fetchImpl = vi.fn(async () => errorResponse(401, 'invalid api key'))

    const error = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl })).catch((e) => e)

    expect(error.reason).toBe('auth')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('reports every model it tried when the chain is exhausted', async () => {
    const fetchImpl = vi.fn(async () => errorResponse(400, RETIRED_SLUG_BODY))

    const error = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl })).catch((e) => e)

    expect(error).toBeInstanceOf(AllModelsFailedError)
    expect(error.reason).toBe('model_missing')
    expect(error.attempts.map((a: { model: string }) => a.model)).toEqual([
      DEFAULT_PRIMARY_MODEL,
      ...DEFAULT_FALLBACK_MODELS,
    ])
  })

  it('pins the call and drops the chain when a model is named', async () => {
    const fetchImpl = vi.fn(async () => errorResponse(400, RETIRED_SLUG_BODY))

    await completePrompt({ prompt: 'hi', model: 'a/one' }, deps({ fetchImpl })).catch(() => {})

    expect(modelsCalled(fetchImpl)).toEqual(['a/one'])
  })

  it('throws not_configured when there is no key', async () => {
    delete process.env.OPENROUTER_API_KEY

    const error = await completePrompt({ prompt: 'hi' }, deps()).catch((e) => e)

    expect(error).toBeInstanceOf(AllModelsFailedError)
    expect(error.reason).toBe('not_configured')
  })

  it('does not retry a timeout on the same model', async () => {
    // Measured on 1 Sep 2026: a long-form generation runs 24.7s to 42s. Retrying
    // a timeout costs another full timeout window to learn the same thing, so
    // the chain moves on rather than spending it.
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    })
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(okResponse('fallback post'))

    const result = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))

    expect(result.text).toBe('fallback post')
    expect(modelsCalled(fetchImpl)).toEqual([DEFAULT_PRIMARY_MODEL, DEFAULT_FALLBACK_MODELS[0]])
  })

  it('reports a timeout as a timeout, not as a generic outage', async () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    })
    const fetchImpl = vi.fn().mockRejectedValue(timeout)

    const error = await completePrompt({ prompt: 'hi' }, deps({ fetchImpl })).catch((e) => e)

    expect(error.reason).toBe('timeout')
    // One attempt per rung, not two.
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('honours AI_ATTEMPTS_PER_MODEL', async () => {
    process.env.AI_ATTEMPTS_PER_MODEL = '3'
    process.env.OPENROUTER_FALLBACK_MODELS = ''
    const fetchImpl = vi.fn(async () => errorResponse(429, 'rate limited'))

    await expect(completePrompt({ prompt: 'hi' }, deps({ fetchImpl }))).rejects.toBeInstanceOf(
      AllModelsFailedError
    )
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })
})

describe('probeModels', () => {
  it('reports every rung separately, not just the first that answers', async () => {
    // The state that hid the outage: the primary serving, the fallback dead,
    // and a chain-shaped probe reporting "ok" right up until the primary went.
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(okResponse('ok'))
      .mockResolvedValueOnce(errorResponse(402, 'credit balance too low'))

    const probes = await probeModels(deps({ fetchImpl }))

    expect(probes).toHaveLength(2)
    expect(probes[0]).toMatchObject({ model: DEFAULT_PRIMARY_MODEL, ok: true })
    expect(probes[1]).toMatchObject({
      model: DEFAULT_FALLBACK_MODELS[0],
      ok: false,
      reason: 'credit',
    })
  })

  it('does not retry, so it reports what is true now', async () => {
    const fetchImpl = vi.fn(async () => errorResponse(429, 'rate limited'))
    const probes = await probeModels(deps({ fetchImpl }))

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(probes.every((p) => !p.ok)).toBe(true)
  })

  it('counts an empty completion as a failure', async () => {
    const fetchImpl = vi.fn(async () => okResponse(''))
    const probes = await probeModels(deps({ fetchImpl }))

    expect(probes[0]).toMatchObject({ ok: false, reason: 'empty' })
  })

  it('returns nothing when there is no key', async () => {
    delete process.env.OPENROUTER_API_KEY
    expect(await probeModels(deps())).toEqual([])
  })
})

describe('describeAiError', () => {
  it('maps an exhausted key to a 503 that tells the user to try again', () => {
    const error = new AllModelsFailedError([
      { model: DEFAULT_PRIMARY_MODEL, status: 403, reason: 'credit', message: KEY_LIMIT_BODY },
    ])
    const info = describeAiError(error)

    expect(info.status).toBe(503)
    expect(info.reason).toBe('credit')
    expect(info.clientMessage).toMatch(/try again/i)
    expect(info.clientMessage).not.toMatch(/Failed to generate content/)
    // The user never sees which key ran dry; the log does.
    expect(info.clientMessage).not.toMatch(/openrouter|deepseek/i)
    expect(info.logDetail).toMatch(/403/)
  })

  it('names the retired model in the log when a slug has gone', () => {
    const info = describeAiError(
      new AllModelsFailedError([
        {
          model: 'inclusionai/ling-2.6-flash',
          status: 400,
          reason: 'model_missing',
          message: RETIRED_SLUG_BODY,
        },
      ])
    )
    expect(info.status).toBe(503)
    expect(info.reason).toBe('model_missing')
    expect(info.logDetail).toContain('inclusionai/ling-2.6-flash')
  })

  it('maps a rate limit to a 503 with a wait-a-minute message', () => {
    const info = describeAiError(
      new AllModelsFailedError([
        { model: DEFAULT_PRIMARY_MODEL, status: 429, reason: 'rate_limit', message: 'busy' },
      ])
    )
    expect(info.status).toBe(503)
    expect(info.reason).toBe('rate_limit')
  })

  it('maps a missing configuration to a 503 that says so', () => {
    const info = describeAiError(new AllModelsFailedError([]))
    expect(info.status).toBe(503)
    expect(info.reason).toBe('not_configured')
  })

  it('maps a timeout to a 504 that says the model was slow', () => {
    const info = describeAiError(
      new AllModelsFailedError([
        { model: DEFAULT_PRIMARY_MODEL, status: null, reason: 'timeout', message: 'aborted' },
      ])
    )
    expect(info.status).toBe(504)
    expect(info.clientMessage).toMatch(/too long/i)
  })

  it('maps an upstream outage to a 502', () => {
    const info = describeAiError(
      new AllModelsFailedError([
        { model: DEFAULT_PRIMARY_MODEL, status: 504, reason: 'unavailable', message: 'aborted' },
      ])
    )
    expect(info.status).toBe(502)
  })

  it('still handles a bare ProviderError from older call sites', () => {
    const info = describeAiError(new ProviderError(429, 'openrouter', 'rate limited'))
    expect(info.status).toBe(503)
    expect(info.reason).toBe('rate_limit')
  })

  it('falls back to a 500 for an unrecognised error', () => {
    const info = describeAiError(new TypeError('boom'))
    expect(info.status).toBe(500)
    expect(info.reason).toBe('unknown')
  })
})
