import { describe, it, expect, vi, afterEach } from 'vitest'
// @ts-expect-error -- plain .mjs probe, no type declarations
import { run, meta } from './sentry-wired.mjs'

/**
 * The three outcomes are the whole point of the probe contract, and the one
 * that matters is "cannot tell". A missing auth token must not read as a
 * healthy Sentry and must not read as a broken one, because a probe that cries
 * wolf on a credential gets muted and then it is not a probe at all.
 */

function stubCredentials() {
  vi.stubEnv('SENTRY_ORG', 'totalaudio')
  vi.stubEnv('SENTRY_PROJECT', 'newsjack')
  vi.stubEnv('SENTRY_AUTH_TOKEN', 'sntrys_fake')
  vi.stubEnv('SENTRY_API_URL', 'https://de.sentry.io')
}

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status ?? 200,
    json: async () => response.body ?? {},
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('sentry-wired probe', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('asks a question rather than naming a file', () => {
    expect(meta.id).toBe('sentry-wired')
    expect(meta.question).toMatch(/\?$/)
    expect(meta.cost).toBe('cheap')
  })

  it('cannot tell when the credentials are absent', async () => {
    vi.stubEnv('SENTRY_ORG', '')
    vi.stubEnv('SENTRY_PROJECT', '')
    vi.stubEnv('SENTRY_AUTH_TOKEN', '')
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/could not check/)
  })

  it('cannot tell when Sentry refuses the request', async () => {
    stubCredentials()
    stubFetch({ ok: false, status: 403 })
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/403/)
  })

  it('is false when the project exists but no event has ever arrived', async () => {
    stubCredentials()
    stubFetch({ ok: true, body: { firstEvent: null, platform: 'javascript-nextjs' } })
    const result = await run()
    expect(result.ok).toBe(false)
    expect(result.summary).toMatch(/never received an event/)
  })

  it('is true once Sentry records a first event, and reports its date', async () => {
    stubCredentials()
    stubFetch({ ok: true, body: { firstEvent: '2026-09-05T11:22:33.000Z' } })
    const result = await run()
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('2026-09-05')
  })

  it('calls the region API host it was given, with a bearer token', async () => {
    stubCredentials()
    const fetchMock = stubFetch({ ok: true, body: { firstEvent: null } })
    await run()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://de.sentry.io/api/0/projects/totalaudio/newsjack/')
    expect(init.headers.Authorization).toBe('Bearer sntrys_fake')
  })
})
