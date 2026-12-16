import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  isProductionRuntime,
  redactRequestPath,
  sanitiseEvent,
  scrubSecrets,
  sentryDsn,
  sharedSentryOptions,
} from './sentry-config'

describe('scrubSecrets', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('replaces an email address', () => {
    expect(scrubSecrets('failed for someone@example.com')).toBe('failed for [EMAIL]')
  })

  it('replaces an OpenRouter key', () => {
    expect(scrubSecrets('401 from sk-or-v1-abc123def456')).toBe('401 from sk-or-v1-[REDACTED]')
  })

  it('replaces a Stripe secret and a webhook secret', () => {
    expect(scrubSecrets('sk_live_abc123 whsec_xyz789')).toBe('sk_[REDACTED] whsec_[REDACTED]')
  })

  it('replaces a bearer token and a JWT', () => {
    const scrubbed = scrubSecrets('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')
    expect(scrubbed).toBe('Bearer [REDACTED]')
  })

  it('leaves ordinary prose alone', () => {
    expect(scrubSecrets('the scan timed out after 300 seconds')).toBe(
      'the scan timed out after 300 seconds'
    )
  })
})

describe('sanitiseEvent', () => {
  it('scrubs the message and every exception value', () => {
    const event = sanitiseEvent({
      message: 'sending to artist@example.com failed',
      exception: {
        values: [
          { value: 'rejected sk_test_deadbeef' },
          { value: 'no secrets here' },
          { value: undefined },
        ],
      },
    } as Parameters<typeof sanitiseEvent>[0])

    expect(event.message).toBe('sending to [EMAIL] failed')
    expect(event.exception?.values?.[0].value).toBe('rejected sk_[REDACTED]')
    expect(event.exception?.values?.[1].value).toBe('no secrets here')
  })

  it('survives an event with no message and no exception', () => {
    expect(() => sanitiseEvent({} as Parameters<typeof sanitiseEvent>[0])).not.toThrow()
  })
})

describe('redactRequestPath', () => {
  it('blanks the value of every secret-bearing query key', () => {
    expect(redactRequestPath('/api/sentry-test?key=let-me-in')).toBe(
      '/api/sentry-test?key=[redacted]'
    )
    expect(redactRequestPath('/auth/callback?code=abc&next=/dashboard')).toBe(
      '/auth/callback?code=[redacted]&next=/dashboard'
    )
  })

  it('blanks a roast share id but keeps the shape', () => {
    expect(redactRequestPath('/roast/9f3c1b')).toBe('/roast/[redacted]')
  })

  it('leaves an ordinary path untouched', () => {
    expect(redactRequestPath('/api/generate')).toBe('/api/generate')
    expect(redactRequestPath('/roast')).toBe('/roast')
  })

  it('returns an empty path unchanged', () => {
    expect(redactRequestPath('')).toBe('')
  })
})

describe('the initialisation gate', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('prefers the server DSN and falls back to the public one', () => {
    vi.stubEnv('SENTRY_DSN', 'https://server@sentry.io/1')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@sentry.io/2')
    expect(sentryDsn()).toBe('https://server@sentry.io/1')

    vi.stubEnv('SENTRY_DSN', '')
    expect(sentryDsn()).toBe('https://public@sentry.io/2')
  })

  it('reports no DSN when neither variable is set', () => {
    vi.stubEnv('SENTRY_DSN', '')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    expect(sentryDsn()).toBeFalsy()
  })

  it('is production on a Vercel production deploy only', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(isProductionRuntime()).toBe(true)

    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(isProductionRuntime()).toBe(false)
  })

  it('falls back to NODE_ENV off Vercel, so local development stays silent', () => {
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('NODE_ENV', 'development')
    expect(isProductionRuntime()).toBe(false)

    vi.stubEnv('NODE_ENV', 'production')
    expect(isProductionRuntime()).toBe(true)
  })
})

describe('sharedSentryOptions', () => {
  it('keeps tracing at a tenth and scrubs through beforeSend', () => {
    const options = sharedSentryOptions('https://public@sentry.io/2')
    expect(options.tracesSampleRate).toBe(0.1)
    expect(options.dsn).toBe('https://public@sentry.io/2')

    const sent = options.beforeSend({
      message: 'mail to artist@example.com bounced',
    } as Parameters<typeof options.beforeSend>[0])
    expect(sent.message).toBe('mail to [EMAIL] bounced')
  })
})
