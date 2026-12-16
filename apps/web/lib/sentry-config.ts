/**
 * Shared Sentry wiring for the three runtimes the web app starts in: Node
 * server, edge and browser.
 *
 * Two rules hold in all three.
 *
 * The SDK only starts when a DSN is present and the deployment is production,
 * so local development, CI and any checkout without the variable stay silent.
 * Nobody's laptop errors reach the issue stream, and the absence of a DSN is a
 * quiet no-op rather than a crash.
 *
 * Every event is scrubbed before it leaves the process. The values most likely
 * to land inside an error message in this repo are exactly the ones that must
 * not be copied into a third-party store: a subscriber's email, an OpenRouter
 * key, a LinkedIn bearer token, a Stripe secret. Sentry keeps events long after
 * a key is rotated, and anyone with access to the project can read them.
 */
import type { ErrorEvent } from '@sentry/nextjs'

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g

/**
 * Secret shapes that can appear in a thrown message here. Each entry is a
 * pattern and the placeholder that replaces it. Add a row rather than a branch.
 */
const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/g, 'Bearer [REDACTED]'],
  [/sk-or-v1-[A-Za-z0-9-]+/g, 'sk-or-v1-[REDACTED]'],
  [/sk_(?:live|test)_[A-Za-z0-9]+/g, 'sk_[REDACTED]'],
  [/rk_(?:live|test)_[A-Za-z0-9]+/g, 'rk_[REDACTED]'],
  [/whsec_[A-Za-z0-9]+/g, 'whsec_[REDACTED]'],
  [/re_[A-Za-z0-9_-]{16,}/g, 're_[REDACTED]'],
  [/eyJ[A-Za-z0-9._-]{20,}/g, '[JWT_REDACTED]'],
]

/** Replace every known secret shape in one string. */
export function scrubSecrets(value: string): string {
  let scrubbed = value.replace(EMAIL_PATTERN, '[EMAIL]')
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    scrubbed = scrubbed.replace(pattern, replacement)
  }
  return scrubbed
}

/** Scrub the message and every exception value on an event, in place. */
export function sanitiseEvent(event: ErrorEvent): ErrorEvent {
  if (event.message) {
    event.message = scrubSecrets(event.message)
  }
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) {
      exception.value = scrubSecrets(exception.value)
    }
  }
  return event
}

/**
 * The DSN, server variable first.
 *
 * Only `NEXT_PUBLIC_SENTRY_DSN` survives into the browser bundle, so the
 * browser always reads the public one and the server prefers the private one
 * when both are set. A DSN is not a secret, but keeping the server on its own
 * variable means the browser can be switched off by unsetting the public one.
 */
export function sentryDsn(): string | undefined {
  return firstNonEmpty(process.env.SENTRY_DSN, process.env.NEXT_PUBLIC_SENTRY_DSN)
}

/**
 * An environment variable that exists and is blank is the same as an absent
 * one, and a blank `SENTRY_DSN` created in Vercel and never filled in would
 * otherwise shadow the public DSN and switch the browser off silently.
 */
function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return undefined
}

/**
 * True only on a production deployment.
 *
 * `VERCEL_ENV` is what separates production from preview, and it is a
 * server-only variable: in the browser bundle only `NODE_ENV` survives, so a
 * preview deploy cannot be told apart from production there. Scope
 * `NEXT_PUBLIC_SENTRY_DSN` to the production environment in Vercel if preview
 * traffic should stay out of the issue stream.
 */
export function isProductionRuntime(): boolean {
  if (process.env.VERCEL_ENV) {
    return process.env.VERCEL_ENV === 'production'
  }
  return process.env.NODE_ENV === 'production'
}

/**
 * Errors that are noise in every Sentry project and carry no diagnosis: browser
 * layout callbacks, aborted fetches, and the cancellations a user causes by
 * navigating away mid-request.
 */
export const IGNORED_ERRORS = [
  'ResizeObserver',
  'Non-Error promise rejection',
  'AbortError',
  'NetworkError',
  'Load failed',
  'cancelled',
]

/**
 * Options every runtime shares.
 *
 * `tracesSampleRate` is deliberately 0.1. This is a £9/month product on a free
 * Sentry tier, and performance tracing is the fastest way to spend a quota that
 * error reporting needs. There is no session replay for the same reason, plus
 * the bundle cost it puts on every public page.
 */
export function sharedSentryOptions(dsn: string) {
  return {
    dsn,
    tracesSampleRate: 0.1,
    debug: false,
    ignoreErrors: IGNORED_ERRORS,
    beforeSend: (event: ErrorEvent) => sanitiseEvent(event),
  }
}

/** Query keys whose value is a bearer secret rather than a filter. */
const SECRET_QUERY_KEYS = new Set([
  'token',
  'secret',
  'key',
  'code',
  'state',
  'access_token',
  'refresh_token',
  'sig',
])

/**
 * Path prefixes whose next segment grants access rather than naming a thing.
 * A roast share id is the whole authorisation for reading that roast, so it
 * travels in links and must not outlive its deletion inside an error store.
 */
const SECRET_PATH_PREFIXES = ['/roast', '/api/roast/public', '/api/email/unsubscribe']

function redactFirstSegment(pathname: string): string {
  for (const prefix of SECRET_PATH_PREFIXES) {
    if (pathname === prefix || !pathname.startsWith(`${prefix}/`)) continue
    const rest = pathname.slice(prefix.length + 1).split('/')
    rest[0] = '[redacted]'
    return `${prefix}/${rest.join('/')}`
  }
  return pathname
}

function redactQueryPair(pair: string): string {
  const equals = pair.indexOf('=')
  if (equals === -1) return pair
  const key = pair.slice(0, equals)
  return SECRET_QUERY_KEYS.has(key.toLowerCase()) ? `${key}=[redacted]` : pair
}

/**
 * Blank the secret-bearing parts of a request path before it is attached to an
 * event. The shape stays readable, which is all the diagnosis needs.
 */
export function redactRequestPath(rawPath: string): string {
  if (!rawPath) return rawPath
  const queryStart = rawPath.indexOf('?')
  const pathname = queryStart === -1 ? rawPath : rawPath.slice(0, queryStart)
  const query = queryStart === -1 ? '' : rawPath.slice(queryStart + 1)

  const safePath = redactFirstSegment(pathname)
  if (!query) return safePath

  const safeQuery = query.split('&').map(redactQueryPair).join('&')
  return `${safePath}?${safeQuery}`
}
