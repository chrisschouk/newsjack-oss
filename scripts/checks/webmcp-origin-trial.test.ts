import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- plain .mjs probe, no type declarations
import {
  assessToken,
  decodeOriginTrialToken,
  meta,
  run,
  splitTokens,
} from './webmcp-origin-trial.mjs'

/**
 * A token in Chromium's layout with a throwaway signature. The probe reads the
 * payload and leaves signature verification to Chrome, so zeros are enough.
 */
function fakeToken(payload: Record<string, unknown>, version = 3): string {
  const json = Buffer.from(JSON.stringify(payload), 'utf8')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(json.length)
  return Buffer.concat([Buffer.from([version]), Buffer.alloc(64), length, json]).toString('base64')
}

const IN_A_MONTH = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60
const LAST_WEEK = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60

function stubFetch(headers: Record<string, string>, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({ status, headers: new Headers(headers) })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('webmcp-origin-trial probe', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks a question and is cheap', () => {
    expect(meta.id).toBe('webmcp-origin-trial')
    expect(meta.cost).toBe('cheap')
    expect(meta.question).toMatch(/\?$/)
  })

  it('decodes the payload out of Chromium’s token layout', () => {
    const decoded = decodeOriginTrialToken(
      fakeToken({ origin: 'https://newsjack.cc:443', feature: 'WebMCP', expiry: IN_A_MONTH })
    )
    expect(decoded.version).toBe(3)
    expect(decoded.payload.feature).toBe('WebMCP')
    expect(decodeOriginTrialToken('not a token').error).toBeDefined()
  })

  it('accepts a live token for this origin and this feature', () => {
    const assessed = assessToken(
      decodeOriginTrialToken(
        fakeToken({ origin: 'https://newsjack.cc:443', feature: 'WebMCP', expiry: IN_A_MONTH })
      )
    )
    expect(assessed.ok).toBe(true)
    expect(assessed.daysLeft).toBeGreaterThanOrEqual(29)
  })

  it('rejects a token minted for another origin, another feature, or yesterday', () => {
    const wrongOrigin = assessToken(
      decodeOriginTrialToken(
        fakeToken({
          origin: 'https://newsjack-preview.vercel.app:443',
          feature: 'WebMCP',
          expiry: IN_A_MONTH,
        })
      )
    )
    expect(wrongOrigin.ok).toBe(false)
    expect(wrongOrigin.lines.join('\n')).toMatch(/not https:\/\/newsjack.cc:443/)

    const wrongFeature = assessToken(
      decodeOriginTrialToken(
        fakeToken({
          origin: 'https://newsjack.cc:443',
          feature: 'DigitalGoods',
          expiry: IN_A_MONTH,
        })
      )
    )
    expect(wrongFeature.ok).toBe(false)

    const expired = assessToken(
      decodeOriginTrialToken(
        fakeToken({ origin: 'https://newsjack.cc:443', feature: 'WebMCP', expiry: LAST_WEEK })
      )
    )
    expect(expired.ok).toBe(false)
    expect(expired.lines.join('\n')).toMatch(/expired/)
  })

  it('splits several comma-separated tokens', () => {
    expect(splitTokens('aaa, bbb ,ccc')).toEqual(['aaa', 'bbb', 'ccc'])
    expect(splitTokens(null)).toEqual([])
  })

  it('reports unknown when the build that sends the header is not deployed yet', async () => {
    // Neither header: the next.config block that sends Origin-Trial also sends
    // Origin-Agent-Cluster, so its absence means the wiring is not live. That
    // is the state of production while the PR adding it is open, and it must
    // not fail that PR's own CI.
    stubFetch({})
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/not live yet/)
    expect(result.summary).toMatch(/WEBMCP_ORIGIN_TRIAL_TOKEN/)
  })

  it('reports false when the wiring is deployed but no token is served', async () => {
    stubFetch({ 'origin-agent-cluster': '?1' })
    const result = await run()
    expect(result.ok).toBe(false)
    expect(result.summary).toMatch(/wiring deployed but sends no token/)
  })

  it('reports true when production sends a valid token', async () => {
    stubFetch({
      'origin-agent-cluster': '?1',
      'origin-trial': fakeToken({
        origin: 'https://newsjack.cc:443',
        feature: 'WebMCP',
        expiry: IN_A_MONTH,
      }),
    })
    const result = await run()
    expect(result.ok).toBe(true)
    expect(result.summary).toMatch(/live/)
  })

  it('reports false when a token is present but not valid for newsjack.cc', async () => {
    stubFetch({
      'origin-agent-cluster': '?1',
      'origin-trial': fakeToken({
        origin: 'https://spotcheck.cc:443',
        feature: 'WebMCP',
        expiry: IN_A_MONTH,
      }),
    })
    const result = await run()
    expect(result.ok).toBe(false)
    expect(result.detail.join('\n')).toMatch(/not https:\/\/newsjack.cc:443/)
  })

  it('reports false when the page opts out of origin isolation, which disables WebMCP', async () => {
    stubFetch({
      'origin-agent-cluster': '?0',
      'origin-trial': fakeToken({
        origin: 'https://newsjack.cc:443',
        feature: 'WebMCP',
        expiry: IN_A_MONTH,
      }),
    })
    const result = await run()
    expect(result.ok).toBe(false)
  })

  it('reports unknown when it cannot reach production', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ENOTFOUND')))
    const result = await run()
    expect(result.ok).toBeNull()
  })
})
