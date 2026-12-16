#!/usr/bin/env node
/**
 * Is WebMCP actually on for visitors to newsjack.cc?
 *
 * The in-page tools register through `document.modelContext`, which Chrome
 * exposes to a visitor only when the response carries a valid origin-trial
 * token for this origin. The code path that sends the header is one env var
 * and a redeploy, and both are invisible from the repo: a token can be unset,
 * set but never built into the running deployment, minted for a preview URL,
 * or expired, and in every case the page loads, the tests pass and nothing
 * registers. That is the shape every incident in CLAUDE.md shares, so this
 * asks production for the header and decodes what it finds.
 *
 * Token layout, from Chromium's trial_token.cc: one version byte (2 or 3), a
 * 64-byte signature, a 4-byte big-endian payload length, then a JSON payload
 * of `{ origin, feature, expiry, isSubdomain?, isThirdParty?, usage? }`. The
 * signature is Chrome's to verify; the payload is enough to tell whether the
 * token names this origin, this feature, and a date that has not passed.
 *
 * Three outcomes, and the middle one is the point. A missing Origin-Trial
 * header is only a finding if the running deployment could have sent one. The
 * same next.config.ts block that sends the token also sends
 * `Origin-Agent-Cluster: ?1`, unconditionally, so that header is the proof
 * that the wiring is deployed: present without a token means the variable is
 * unset and that is FALSE; absent means the build is not live yet and this
 * probe cannot tell, which is how a PR adding the wiring gets a green CI
 * before it has merged.
 *
 * Node built-ins only, matching the rest of scripts/checks.
 */

const SITE = 'https://newsjack.cc'
const EXPECTED_ORIGIN = 'https://newsjack.cc:443'
const FEATURE = /webmcp|modelcontext/i
const FETCH_TIMEOUT_MS = 10_000
const SIGNATURE_BYTES = 64
const DAY_MS = 24 * 60 * 60 * 1000

export const meta = {
  id: 'webmcp-origin-trial',
  question:
    'Does newsjack.cc send a valid WebMCP origin-trial token, so the in-page tools are on for visitors?',
  reads: 'the live response headers of https://newsjack.cc',
  cost: 'cheap',
}

const SETUP_HINT = [
  'Register https://newsjack.cc for the WebMCP trial at https://developer.chrome.com/origintrials',
  'Set WEBMCP_ORIGIN_TRIAL_TOKEN in the Vercel project and redeploy (headers are bound at build time)',
  'Until then the tools reach only a Chrome with chrome://flags/#enable-webmcp-testing enabled',
]

/** The header next.config.ts sends alongside the token, whether or not a token is set. */
const WIRING_MARKER = { header: 'origin-agent-cluster', value: '?1' }

const NOT_DEPLOYED_HINT = [
  `the build that sends Origin-Trial also sends ${WIRING_MARKER.header}: ${WIRING_MARKER.value}; production sends neither`,
  'merge and deploy, then set WEBMCP_ORIGIN_TRIAL_TOKEN in the Vercel project and redeploy',
  'this probe will report FALSE once the wiring is live without a token, and true once a valid token is served',
]

/** The payload of one token, or a reason it could not be read. */
export function decodeOriginTrialToken(token) {
  let bytes
  try {
    bytes = Buffer.from(token.trim(), 'base64')
  } catch {
    return { error: 'not base64' }
  }
  if (bytes.length < 1 + SIGNATURE_BYTES + 4) return { error: 'too short to be a trial token' }

  const version = bytes[0]
  if (version !== 2 && version !== 3) return { error: `unknown token version ${version}` }

  const lengthAt = 1 + SIGNATURE_BYTES
  const payloadLength = bytes.readUInt32BE(lengthAt)
  const payloadStart = lengthAt + 4
  if (payloadStart + payloadLength > bytes.length)
    return { error: 'payload length overruns the token' }

  try {
    const payload = JSON.parse(
      bytes.subarray(payloadStart, payloadStart + payloadLength).toString('utf8')
    )
    return { version, payload }
  } catch {
    return { error: 'payload is not JSON' }
  }
}

function originMatches(payload) {
  if (payload.origin === EXPECTED_ORIGIN) return true
  if (!payload.isSubdomain || typeof payload.origin !== 'string') return false
  const host = payload.origin.replace(/^https:\/\//, '').replace(/:443$/, '')
  return EXPECTED_ORIGIN.replace(/^https:\/\//, '')
    .replace(/:443$/, '')
    .endsWith(`.${host}`)
}

/** ok / problems for one decoded token, as detail lines. */
export function assessToken(decoded, now = Date.now()) {
  if (decoded.error) return { ok: false, lines: [`token could not be decoded: ${decoded.error}`] }

  const { payload } = decoded
  const problems = []
  if (!originMatches(payload))
    problems.push(`token is for ${payload.origin}, not ${EXPECTED_ORIGIN}`)
  if (!FEATURE.test(String(payload.feature)))
    problems.push(`token is for feature ${payload.feature}, not WebMCP`)

  const expiryMs = Number(payload.expiry) * 1000
  const expiry = Number.isFinite(expiryMs) ? new Date(expiryMs) : null
  if (!expiry) problems.push('token has no readable expiry')
  else if (expiryMs <= now) problems.push(`token expired on ${expiry.toISOString().slice(0, 10)}`)

  const daysLeft = expiry ? Math.floor((expiryMs - now) / DAY_MS) : null
  const lines = [
    `feature: ${payload.feature}`,
    `origin: ${payload.origin}${payload.isSubdomain ? ' (subdomains included)' : ''}`,
    expiry
      ? `expires: ${expiry.toISOString().slice(0, 10)} (${daysLeft} days)`
      : 'expires: unreadable',
    ...problems,
  ]
  return { ok: problems.length === 0, lines, daysLeft }
}

/** Every token in the header value. Chrome accepts several, comma separated. */
export function splitTokens(headerValue) {
  return (headerValue ?? '')
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
}

async function fetchHeaders() {
  const response = await fetch(SITE, {
    method: 'GET',
    redirect: 'follow',
    headers: { Accept: 'text/html' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  return {
    status: response.status,
    originTrial: response.headers.get('origin-trial'),
    agentCluster: response.headers.get('origin-agent-cluster'),
  }
}

export async function run() {
  let headers
  try {
    headers = await fetchHeaders()
  } catch (error) {
    return { ok: null, summary: `could not check: ${error.message}`, detail: [`GET ${SITE}`] }
  }

  const detail = [
    `GET ${SITE} → ${headers.status}`,
    `Origin-Agent-Cluster: ${headers.agentCluster ?? 'absent'}`,
  ]
  if (headers.agentCluster === '?0') {
    detail.push('Origin-Agent-Cluster ?0 disables WebMCP even with a valid token')
  }

  const tokens = splitTokens(headers.originTrial)
  if (tokens.length === 0) {
    const wiringDeployed = headers.agentCluster === WIRING_MARKER.value
    if (!wiringDeployed) {
      return {
        ok: null,
        summary:
          'could not check: the deployment that sends Origin-Trial is not live yet; after merge, set WEBMCP_ORIGIN_TRIAL_TOKEN in Vercel and redeploy',
        detail: [...detail, ...NOT_DEPLOYED_HINT],
      }
    }
    return {
      ok: false,
      summary:
        'newsjack.cc has the Origin-Trial wiring deployed but sends no token, so WebMCP tools are off for visitors',
      detail: [
        ...detail,
        'WEBMCP_ORIGIN_TRIAL_TOKEN is unset or was added after the last build',
        ...SETUP_HINT,
      ],
    }
  }

  const assessments = tokens.map((token) => assessToken(decodeOriginTrialToken(token)))
  const valid = assessments.filter((a) => a.ok)
  for (const a of assessments) detail.push(...a.lines)

  if (valid.length === 0 || headers.agentCluster === '?0') {
    return {
      ok: false,
      summary: `Origin-Trial header present but no token enables WebMCP for ${EXPECTED_ORIGIN}`,
      detail: [...detail, ...SETUP_HINT],
    }
  }

  const soonest = Math.min(...valid.map((a) => a.daysLeft))
  return {
    ok: true,
    summary: `WebMCP origin trial is live for newsjack.cc, ${soonest} days before the token expires`,
    detail,
  }
}
