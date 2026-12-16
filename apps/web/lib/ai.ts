/**
 * Every model call NewsJack makes goes through this module.
 *
 * One provider, OpenRouter, and a chain of models behind it. There is no
 * Anthropic path any more: the house standard is that LLM calls go via
 * OpenRouter and never to a vendor SDK directly, and the Anthropic key this
 * module used to fall back to had been answering "your credit balance is too
 * low" for long enough that `hasFallback: true` was counting a rung that could
 * not serve a single request.
 *
 * The failure this module exists to survive happened on 7 Aug 2026: the
 * OpenRouter key hit its monthly cap, every call returned 403, and the old code
 * only failed over when the key was *absent*, so a present-but-dead key meant
 * no fallback at all and a bare 500 on the cornerstone feature.
 */

export type ProviderName = 'openrouter'

export interface CompleteOptions {
  prompt: string
  system?: string
  maxTokens?: number
  /**
   * Pins the call to one model and drops the fallback chain. Naming a slug is
   * a deliberate "I want exactly this", so it is not quietly widened back into
   * a chain. Leave it unset to get the configured chain.
   */
  model?: string
  temperature?: number
  /**
   * Sticky routing key for OpenRouter prompt caching. DeepSeek and Z.AI both
   * cache automatically; Z.AI in particular keeps requests with the same
   * session on the same cache. Pass a stable per-user or per-task id (at most
   * 256 characters). Leave unset for one-off calls that will not be repeated.
   */
  sessionId?: string
}

/**
 * Tokens billed for one completion, split the way OpenRouter prices them.
 *
 * `cachedTokens` are prompt tokens served from cache (cheaper). `cacheWriteTokens`
 * are prompt tokens written into the cache on a miss. Without this split the
 * only figure anyone sees is a flat prompt count, which hides whether the
 * stable system prefix is actually hitting cache.
 */
export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  cachedTokens: number
  cacheWriteTokens: number
}

export interface CompleteResult {
  text: string
  model: string
  provider: ProviderName
  usage?: TokenUsage
}

/**
 * A call that came back with an HTTP status, as opposed to a network failure.
 * The OpenRouter path is a bare fetch, so without this callers had no way to
 * tell "rate limited" from "the model returned nonsense".
 */
export class ProviderError extends Error {
  readonly status: number
  readonly provider: ProviderName

  constructor(status: number, provider: ProviderName, message: string) {
    super(message)
    this.name = 'ProviderError'
    this.status = status
    this.provider = provider
  }
}

class NetworkError extends Error {
  readonly provider: ProviderName
  /** Distinguishes "the model was too slow" from "the network broke". */
  readonly isTimeout: boolean

  constructor(provider: ProviderName, message: string, isTimeout = false) {
    super(message)
    this.name = 'NetworkError'
    this.provider = provider
    this.isTimeout = isTimeout
  }
}

/**
 * Why an attempt failed, in terms an operator can act on.
 *
 * `credit` and `auth` are properties of the *key*, so they end the whole chain:
 * every rung rides the same OpenRouter key and trying a second model with a
 * dead key just spends latency to fail again. `model_missing` is the opposite —
 * it is a property of one rung, and it is exactly why a second rung exists.
 * OpenRouter retires slugs (inclusionai/ling-2.6-flash is simply gone), and a
 * retired slug should name itself in the logs rather than hide inside
 * "unavailable".
 */
export type FailureReason =
  | 'not_configured'
  | 'credit'
  | 'auth'
  | 'model_missing'
  | 'rate_limit'
  | 'timeout'
  | 'unavailable'
  | 'empty'

/** Reasons that mean the key is dead, so no later rung can succeed either. */
const KEY_LEVEL_REASONS: ReadonlySet<FailureReason> = new Set<FailureReason>(['credit', 'auth'])

export interface ModelAttempt {
  model: string
  status: number | null
  reason: FailureReason
  message: string
}

/**
 * Thrown when every rung in the chain has been tried and none produced usable
 * text. Carries the per-model attempts so the log line names the real cause and
 * the HTTP layer can pick an honest status code.
 */
export class AllModelsFailedError extends Error {
  readonly attempts: ModelAttempt[]
  readonly reason: FailureReason

  constructor(attempts: ModelAttempt[]) {
    const reason = worstReason(attempts)
    super(
      attempts.length === 0
        ? 'No AI provider API key found. Set OPENROUTER_API_KEY.'
        : `All models failed (${reason}): ` +
            attempts.map((a) => `${a.model} ${a.status ?? 'network'} ${a.message}`).join(' | ')
    )
    this.name = 'AllModelsFailedError'
    this.attempts = attempts
    this.reason = reason
  }
}

// A dead or exhausted key stays broken until a human tops it up, so it is never
// retried. Everything else here is worth one more go: rate limits and gateway
// errors clear on their own, and OpenRouter's shared pool 429s often enough
// that a single retry turns most of them into a success.
const RETRYABLE_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529])

// Measured, not guessed. Five long-form generations on the primary model on
// 1 Sep 2026 took 24.7s, 35.0s and 42.0s: a `long` post budgets 1600 tokens and
// the DeepSeek Flash family is not fast at that length. The previous 25s ceiling
// sat underneath the *median*, so every long post would have timed out, retried,
// timed out again, fallen to the second rung and 502'd after about 100 seconds.
// 60s clears the observed maximum with room to spare.
const DEFAULT_TIMEOUT_MS = 60_000
const DEFAULT_ATTEMPTS_PER_MODEL = 2
const DEFAULT_RETRY_DELAY_MS = 500

/**
 * The chain, in the order it is tried.
 *
 * Two rungs, both from the approved pair Chris set on 21 Sep 2026:
 * `deepseek/deepseek-v4.1-flash`, then `~z-ai/glm-flash-latest`. That retired
 * the previous chain of the floating `~deepseek/deepseek-v4-flash-latest` alias
 * with the pinned `deepseek/deepseek-v4-flash` behind it.
 *
 * The primary is pinned. The fallback is a floating alias from a different
 * family, so a retired DeepSeek slug or a DeepSeek-wide outage moves down the
 * chain instead of failing the call, and a GLM version retirement needs no
 * deploy. The previous design could not cover a DeepSeek-wide outage because
 * both rungs were DeepSeek Flash.
 *
 * OpenRouter's own in-request `models: [...]` array is deliberately not used.
 * It validates every slug up front and rejects the whole request with a 400 if
 * any one of them is retired, so it fails at exactly the moment a fallback is
 * supposed to help.
 */
export const DEFAULT_PRIMARY_MODEL = 'deepseek/deepseek-v4.1-flash'
export const DEFAULT_FALLBACK_MODELS = ['~z-ai/glm-flash-latest']

/**
 * The models this deployment will try, in order.
 *
 * `OPENROUTER_MODEL` replaces the primary and `OPENROUTER_FALLBACK_MODELS` (a
 * comma-separated list) replaces the rest, so the chain can be re-pointed from
 * Vercel without a code change. An empty list means no key, which callers
 * report as `not_configured` rather than as a model failure.
 */
export function configuredModels(): string[] {
  if (!process.env.OPENROUTER_API_KEY) return []

  const primary = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_PRIMARY_MODEL
  const configuredFallbacks = process.env.OPENROUTER_FALLBACK_MODELS
  const fallbacks = (
    configuredFallbacks === undefined ? DEFAULT_FALLBACK_MODELS : configuredFallbacks.split(',')
  )
    .map((model) => model.trim())
    .filter(Boolean)

  return [primary, ...fallbacks.filter((model) => model !== primary)]
}

/**
 * Seams for tests. Production passes nothing and gets the real network.
 */
export interface AiDeps {
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}

// A retired or mistyped slug. OpenRouter answers 400 "<slug> is not a valid
// model ID" rather than 404, so the body has to be read to tell it apart from
// an ordinary bad request. Verified against the live API on 1 Sep 2026.
const MODEL_MISSING_BODY = /not a valid model|no (?:allowed|endpoints) found|model not found/i

// OpenRouter reports an exhausted key as 403 with "limit exceeded" in the body;
// other gateways use 402.
const CREDIT_BODY = /limit exceeded|credit|quota|billing/i

/** A fault in one rung: the next model in the chain may still work. */
function classifyModel(status: number, body: string): FailureReason | null {
  if (status === 404) return 'model_missing'
  if (status === 400 && MODEL_MISSING_BODY.test(body)) return 'model_missing'
  return null
}

/** A fault in the key: every rung rides the same one, so none of them will work. */
function classifyKey(status: number, body: string): FailureReason | null {
  if (status === 402) return 'credit'
  if (status === 403 && CREDIT_BODY.test(body)) return 'credit'
  if (status === 401 || status === 403) return 'auth'
  return null
}

function classify(status: number | null, body: string): FailureReason {
  if (status === null) return 'unavailable'
  const identified = classifyModel(status, body) ?? classifyKey(status, body)
  if (identified) return identified
  return status === 429 ? 'rate_limit' : 'unavailable'
}

function worstReason(attempts: ModelAttempt[]): FailureReason {
  if (attempts.length === 0) return 'not_configured'
  const order: FailureReason[] = [
    'credit',
    'auth',
    'model_missing',
    'rate_limit',
    'timeout',
    'empty',
    'unavailable',
  ]
  for (const reason of order) {
    if (attempts.some((a) => a.reason === reason)) return reason
  }
  return 'unavailable'
}

function isRetryable(status: number | null): boolean {
  return status === null || RETRYABLE_STATUSES.has(status)
}

function timeoutMs(): number {
  const configured = Number(process.env.AI_REQUEST_TIMEOUT_MS)
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS
}

function attemptsPerModel(): number {
  const configured = Number(process.env.AI_ATTEMPTS_PER_MODEL)
  return Number.isFinite(configured) && configured >= 1
    ? Math.floor(configured)
    : DEFAULT_ATTEMPTS_PER_MODEL
}

function asNonNegInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/** Pulls billing-split usage out of an OpenRouter chat-completions body. */
export function parseOpenRouterUsage(data: unknown): TokenUsage | undefined {
  if (!data || typeof data !== 'object') return undefined
  const usage = (data as { usage?: Record<string, unknown> }).usage
  if (!usage || typeof usage !== 'object') return undefined

  const details =
    usage.prompt_tokens_details && typeof usage.prompt_tokens_details === 'object'
      ? (usage.prompt_tokens_details as Record<string, unknown>)
      : {}

  const promptTokens = asNonNegInt(usage.prompt_tokens)
  const completionTokens = asNonNegInt(usage.completion_tokens)
  if (promptTokens === 0 && completionTokens === 0) return undefined

  return {
    promptTokens,
    completionTokens,
    cachedTokens: asNonNegInt(details.cached_tokens),
    cacheWriteTokens: asNonNegInt(details.cache_write_tokens),
  }
}

function logUsage(model: string, usage: TokenUsage | undefined): void {
  if (!usage) return
  const uncached = Math.max(0, usage.promptTokens - usage.cachedTokens)
  console.info(
    `[ai] usage model=${model} prompt=${usage.promptTokens} completion=${usage.completionTokens} ` +
      `cached=${usage.cachedTokens} cache_write=${usage.cacheWriteTokens} uncached_prompt=${uncached}`
  )
}

/**
 * Builds the OpenRouter request body. Key order is fixed so identical calls
 * serialise identically: tools/system-equivalent fields first, then the
 * varying user prompt via messages. Volatile session routing sits after the
 * stable fields.
 */
export function buildOpenRouterRequestBody(options: CompleteOptions & { model: string }): string {
  // System first, then user: the reusable prefix must lead for automatic cache
  // hits on DeepSeek and Z.AI. Do not insert timestamps or ids into system.
  const messages: Array<{ role: 'system' | 'user'; content: string }> = []
  if (options.system) messages.push({ role: 'system', content: options.system })
  messages.push({ role: 'user', content: options.prompt })

  const body: Record<string, unknown> = {
    model: options.model,
    messages,
    max_tokens: options.maxTokens ?? 1024,
    // Not optional, and not a tuning knob. The DeepSeek Flash family are
    // reasoning models, and reasoning tokens are drawn from max_tokens: with
    // reasoning left on, a normal generation prompt spent all 1024 tokens
    // thinking and returned an empty string with finish_reason "length", after
    // 32 seconds. Every generation would have failed over and then 502'd. With
    // it off the same prompt answers in 8s using 120 tokens. OpenRouter ignores
    // this for models that do not reason.
    reasoning: { enabled: false },
  }
  if (options.temperature !== undefined) body.temperature = options.temperature
  if (options.sessionId) body.session_id = options.sessionId.slice(0, 256)

  return JSON.stringify(body)
}

async function readCompletion(response: Response, requestedModel: string): Promise<CompleteResult> {
  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new ProviderError(
      response.status,
      'openrouter',
      `OpenRouter API error (${response.status}): ${errorText}`
    )
  }

  const data = await response.json()
  const text = data.choices?.[0]?.message?.content ?? ''
  const usage = parseOpenRouterUsage(data)
  logUsage(data.model || requestedModel, usage)
  return {
    text: String(text).trim(),
    model: data.model || requestedModel,
    provider: 'openrouter',
    usage,
  }
}

async function callOpenRouter(
  options: CompleteOptions & { model: string },
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<CompleteResult> {
  let response: Response
  try {
    response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://newsjack.cc',
        'X-Title': 'NewsJack',
      },
      body: buildOpenRouterRequestBody(options),
      signal: AbortSignal.timeout(timeoutMs()),
    })
  } catch (err) {
    // Network failure, DNS, or the timeout above. No status to report, so the
    // caller decides from the reason whether a retry is worth anything.
    const isTimeout = err instanceof Error && err.name === 'TimeoutError'
    throw new NetworkError(
      'openrouter',
      err instanceof Error ? err.message : String(err),
      isTimeout
    )
  }

  return readCompletion(response, options.model)
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function attemptReason(err: unknown, status: number | null, message: string): FailureReason {
  if (err instanceof NetworkError && err.isTimeout) return 'timeout'
  if (err instanceof ProviderError && err.status === 502 && /empty completion/.test(message)) {
    return 'empty'
  }
  return classify(status, message)
}

function describeAttempt(model: string, err: unknown): ModelAttempt {
  const status = err instanceof ProviderError ? err.status : null
  const message = err instanceof Error ? err.message : String(err)
  return { model, status, reason: attemptReason(err, status, message), message }
}

interface RungOutcome {
  result?: CompleteResult
  /** The key is dead, so no later rung can succeed. Stop the chain. */
  keyIsDead?: boolean
}

/**
 * Runs one rung of the chain, with its retries. Records every attempt so the
 * caller can report the whole picture rather than only the last failure.
 */
async function tryModel(
  model: string,
  options: CompleteOptions,
  apiKey: string,
  io: Required<AiDeps>,
  attempts: ModelAttempt[]
): Promise<RungOutcome> {
  const maxAttempts = attemptsPerModel()

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await callOpenRouter({ ...options, model }, apiKey, io.fetchImpl)
      if (!result.text) {
        // A 200 with no text is as useless to the caller as a 500. It is what a
        // reasoning model returns when thinking consumed the token budget.
        throw new ProviderError(502, 'openrouter', 'Provider returned an empty completion')
      }
      return { result }
    } catch (err) {
      const record = describeAttempt(model, err)
      attempts.push(record)
      console.error(
        `[ai] ${model} attempt ${attempt}/${maxAttempts} failed (${record.reason}, status=${record.status ?? 'network'}): ${record.message}`
      )

      if (KEY_LEVEL_REASONS.has(record.reason)) return { keyIsDead: true }
      // A timeout is not a blip. Retrying the same model costs another full
      // timeout window to learn the same thing, so the chain moves on instead.
      if (record.reason === 'timeout') return {}
      if (attempt >= maxAttempts || !isRetryable(record.status)) return {}
      await io.sleep(DEFAULT_RETRY_DELAY_MS * attempt)
    }
  }

  return {}
}

/**
 * Unified completion helper for NewsJack.
 *
 * Walks the model chain, retrying the transient failures and moving straight on
 * from the terminal ones. Throws AllModelsFailedError only when nothing is left
 * to try, so one model having a bad day never reaches the user.
 */
export async function completePrompt(
  options: CompleteOptions,
  deps: AiDeps = {}
): Promise<CompleteResult> {
  const io: Required<AiDeps> = {
    fetchImpl: deps.fetchImpl ?? fetch,
    sleep: deps.sleep ?? defaultSleep,
  }

  const apiKey = process.env.OPENROUTER_API_KEY
  const attempts: ModelAttempt[] = []
  // An explicit model pins the call; otherwise the configured chain applies.
  const models = apiKey ? (options.model ? [options.model] : configuredModels()) : []

  for (const model of models) {
    const outcome = await tryModel(model, options, apiKey as string, io, attempts)
    if (outcome.result) return outcome.result
    if (outcome.keyIsDead) break
  }

  throw new AllModelsFailedError(attempts)
}

export interface ModelProbe {
  model: string
  ok: boolean
  latencyMs: number
  reason?: FailureReason
  detail?: string
}

/** Small enough to be cheap, big enough to survive a model that pads its reply. */
const PROBE_PROMPT = 'Reply with the single word: ok'
const PROBE_MAX_TOKENS = 64

/**
 * Calls every rung in the chain separately and reports each one.
 *
 * Deliberately not `completePrompt`. A chain probe returns "ok" as soon as any
 * rung answers, which is precisely the state that hid the outage: the primary
 * was serving, the fallback was dead, and the endpoint reported healthy right
 * up until the primary went too. Each rung gets one attempt, because a probe
 * should report what is true now rather than what is true after two retries.
 */
export async function probeModels(deps: AiDeps = {}): Promise<ModelProbe[]> {
  const fetchImpl = deps.fetchImpl ?? fetch
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return []

  const probes: ModelProbe[] = []
  for (const model of configuredModels()) {
    const startedAt = Date.now()
    try {
      const result = await callOpenRouter(
        { prompt: PROBE_PROMPT, maxTokens: PROBE_MAX_TOKENS, model },
        apiKey,
        fetchImpl
      )
      probes.push(
        result.text
          ? { model, ok: true, latencyMs: Date.now() - startedAt }
          : {
              model,
              ok: false,
              latencyMs: Date.now() - startedAt,
              reason: 'empty',
              detail: 'returned an empty completion',
            }
      )
    } catch (err) {
      const record = describeAttempt(model, err)
      probes.push({
        model,
        ok: false,
        latencyMs: Date.now() - startedAt,
        reason: record.reason,
        detail: record.message,
      })
    }
  }

  return probes
}

export interface AiErrorInfo {
  status: number
  clientMessage: string
  logDetail: string
  reason: FailureReason | 'unknown'
}

const RETRY_SOON_MESSAGE =
  'Jack creation is temporarily unavailable while we sort out a provider issue. Please try again shortly.'

const MODEL_SILENT_MESSAGE = 'The writing model did not respond. Please try again in a moment.'

/**
 * What the user is told for each way the chain can fail.
 *
 * A table rather than a ladder of ifs, so adding a FailureReason is a compile
 * error here until someone decides what the user should see. `credit`, `auth`
 * and `model_missing` share a message deliberately: all three need a human to
 * fix something, and none of that is the user's business. The log tells us
 * apart which one it was.
 */
const CHAIN_RESPONSES: Record<FailureReason, { status: number; clientMessage: string }> = {
  not_configured: {
    status: 503,
    clientMessage: 'Jack creation is not configured on this deployment. We have been alerted.',
  },
  credit: { status: 503, clientMessage: RETRY_SOON_MESSAGE },
  auth: { status: 503, clientMessage: RETRY_SOON_MESSAGE },
  model_missing: { status: 503, clientMessage: RETRY_SOON_MESSAGE },
  rate_limit: {
    status: 503,
    clientMessage: 'The writing model is busy right now. Please try again in a minute.',
  },
  timeout: { status: 504, clientMessage: 'The writing model took too long. Please try again.' },
  empty: { status: 502, clientMessage: MODEL_SILENT_MESSAGE },
  unavailable: { status: 502, clientMessage: MODEL_SILENT_MESSAGE },
}

function chainLogDetail(error: AllModelsFailedError): string {
  if (error.reason === 'not_configured') return 'no OPENROUTER_API_KEY configured'
  return (
    `all models failed reason=${error.reason} ` +
    error.attempts.map((a) => `${a.model}:${a.status ?? 'network'}`).join(',')
  )
}

/**
 * Maps a thrown completion error to an HTTP response.
 *
 * Nothing here is the user's fault, so nothing here is a 500 with a shrug. The
 * user gets a message that says whether waiting will help; the log line names
 * the model and status so we know what to fix.
 */
export function describeAiError(error: unknown): AiErrorInfo {
  if (error instanceof AllModelsFailedError) {
    return {
      ...CHAIN_RESPONSES[error.reason],
      logDetail: chainLogDetail(error),
      reason: error.reason,
    }
  }

  if (error instanceof ProviderError) {
    return {
      status: error.status === 429 || error.status === 403 ? 503 : 502,
      clientMessage: MODEL_SILENT_MESSAGE,
      logDetail: `${error.provider} ProviderError status=${error.status} message=${error.message}`,
      reason: classify(error.status, error.message),
    }
  }

  return {
    status: 500,
    clientMessage: 'Failed to create a Jack',
    logDetail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    reason: 'unknown',
  }
}
