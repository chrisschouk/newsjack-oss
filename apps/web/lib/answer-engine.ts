/**
 * Visitors who arrive from an AI answer engine.
 *
 * Someone who clicks a NewsJack citation in ChatGPT or Perplexity has already
 * been told roughly what NewsJack is. They want the short answer confirmed and
 * something to try, so the site greets them differently (AnswerEngineBand) and
 * records where they came from.
 *
 * Detection reads two signals. The referrer is the reliable one when the engine
 * sends it; ChatGPT also appends `utm_source=chatgpt.com` to the links it cites,
 * which survives when the referrer is stripped. Pure, so it is tested without a
 * browser.
 */

export const ANSWER_ENGINE_IDS = ['chatgpt', 'perplexity', 'gemini', 'copilot', 'claude'] as const
export type AnswerEngineId = (typeof ANSWER_ENGINE_IDS)[number]

interface EngineSpec {
  label: string
  hosts: string[]
  utmSources: string[]
}

export const ANSWER_ENGINES: Record<AnswerEngineId, EngineSpec> = {
  chatgpt: {
    label: 'ChatGPT',
    hosts: ['chatgpt.com', 'chat.openai.com'],
    utmSources: ['chatgpt.com', 'chatgpt', 'openai'],
  },
  perplexity: {
    label: 'Perplexity',
    hosts: ['perplexity.ai'],
    utmSources: ['perplexity', 'perplexity.ai'],
  },
  gemini: {
    label: 'Gemini',
    hosts: ['gemini.google.com'],
    utmSources: ['gemini', 'gemini.google.com'],
  },
  copilot: {
    label: 'Copilot',
    hosts: ['copilot.microsoft.com'],
    utmSources: ['copilot', 'copilot.microsoft.com'],
  },
  claude: {
    label: 'Claude',
    hosts: ['claude.ai'],
    utmSources: ['claude', 'claude.ai'],
  },
}

export interface AnswerEngineArrival {
  engine: AnswerEngineId
  label: string
  via: 'referrer' | 'utm'
}

function hostOf(referrer: string): string | null {
  try {
    return new URL(referrer).hostname.toLowerCase()
  } catch {
    return null
  }
}

function matchesHost(host: string, candidate: string): boolean {
  return host === candidate || host.endsWith(`.${candidate}`)
}

function arrival(engine: AnswerEngineId, via: AnswerEngineArrival['via']): AnswerEngineArrival {
  return { engine, label: ANSWER_ENGINES[engine].label, via }
}

function engineForHost(host: string): AnswerEngineId | null {
  return (
    ANSWER_ENGINE_IDS.find((id) =>
      ANSWER_ENGINES[id].hosts.some((candidate) => matchesHost(host, candidate))
    ) ?? null
  )
}

function engineForUtm(utm: string): AnswerEngineId | null {
  return (
    ANSWER_ENGINE_IDS.find((id) => id === utm || ANSWER_ENGINES[id].utmSources.includes(utm)) ??
    null
  )
}

export function detectAnswerEngine(input: {
  referrer?: string | null
  search?: string | null
}): AnswerEngineArrival | null {
  const host = input.referrer ? hostOf(input.referrer) : null
  const byHost = host ? engineForHost(host) : null
  if (byHost) return arrival(byHost, 'referrer')

  const params = new URLSearchParams(input.search ?? '')
  const utm = (params.get('utm_source') ?? params.get('src') ?? '').trim().toLowerCase()
  const byUtm = utm ? engineForUtm(utm) : null
  return byUtm ? arrival(byUtm, 'utm') : null
}

export function isAnswerEngineId(value: unknown): value is AnswerEngineId {
  return typeof value === 'string' && (ANSWER_ENGINE_IDS as readonly string[]).includes(value)
}

export interface ArrivalReport {
  engine: AnswerEngineId
  via: AnswerEngineArrival['via']
  landingPath: string
}

const PATH_MAX = 200

/**
 * Validates the body the browser beacons to `/api/attribution/arrival`. Only
 * the engine, the signal and the landing path are kept; anything else in the
 * body is dropped, so the server event can never carry a query string, a draft
 * or an email.
 */
export function parseArrivalReport(body: unknown): ArrivalReport | null {
  if (!body || typeof body !== 'object') return null
  const { engine, via, landingPath } = body as Record<string, unknown>
  if (!isAnswerEngineId(engine)) return null
  if (via !== 'referrer' && via !== 'utm') return null
  if (typeof landingPath !== 'string' || !landingPath.startsWith('/')) return null
  const path = landingPath.split(/[?#]/)[0].slice(0, PATH_MAX)
  return { engine, via, landingPath: path }
}

/**
 * Carries the engine onto an in-site link as `src=`, so the roast, sign-up and
 * pricing pages can attribute their own events without any stored state.
 */
export function withSource(href: string, engine: AnswerEngineId | null | undefined): string {
  if (!engine) return href
  const [path, hash] = href.split('#')
  const joiner = path.includes('?') ? '&' : '?'
  return `${path}${joiner}src=${engine}${hash ? `#${hash}` : ''}`
}

/** True when the referrer is this site, i.e. the `src=` came from our own link. */
export function isInternalReferrer(referrer: string, origin: string): boolean {
  if (!referrer) return false
  try {
    return new URL(referrer).origin === origin
  } catch {
    return false
  }
}
