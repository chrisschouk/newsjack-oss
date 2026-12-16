#!/usr/bin/env node
/**
 * Has Sentry ever received an error from production?
 *
 * Wiring an SDK in is not the same as errors arriving, and the gap between the
 * two is the exact shape this directory exists to catch. The AI health endpoint
 * reported ok for three days because it read which environment variables were
 * set rather than which calls answered. An error monitor is the same trap with
 * a longer fuse: it is silent when it works and silent when it is broken, and
 * the day someone needs it is the day they find out which.
 *
 * So this asks Sentry, not the repo. `firstEvent` on the project is Sentry's
 * own record of when an event first arrived, and it is null until one does.
 *
 * To make an event arrive on purpose, set SENTRY_TEST_KEY in Vercel and call
 * https://newsjack.cc/api/sentry-test?key=<that key> once.
 *
 * Node built-ins only, matching the rest of scripts/checks.
 */

const API_TIMEOUT_MS = 10_000

export const meta = {
  id: 'sentry-wired',
  question: 'Has Sentry ever received an error from production?',
  reads: 'the Sentry API (project detail)',
  cost: 'cheap',
}

const SETUP_HINT = [
  'Set SENTRY_ORG, SENTRY_PROJECT and SENTRY_AUTH_TOKEN to let this probe see.',
  'The auth token is an organisation token from Sentry settings, scope project:read.',
  'For an EU-region organisation also set SENTRY_API_URL=https://de.sentry.io.',
]

function credentials() {
  return {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    token: process.env.SENTRY_AUTH_TOKEN,
    apiUrl: (process.env.SENTRY_API_URL || 'https://sentry.io').replace(/\/+$/, ''),
  }
}

async function fetchProject({ apiUrl, org, project, token }) {
  const url = `${apiUrl}/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/`
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Sentry returned ${response.status} for ${org}/${project}`)
  }
  return response.json()
}

function describe(payload, { org, project }) {
  const firstEvent = payload.firstEvent
  const detail = [
    `project: ${org}/${project}`,
    `platform: ${payload.platform || 'unset'}`,
    'trigger one on purpose: GET /api/sentry-test?key=$SENTRY_TEST_KEY',
  ]

  if (!firstEvent) {
    return {
      ok: false,
      summary: 'Sentry has this project but has never received an event',
      detail,
    }
  }

  return {
    ok: true,
    summary: `Sentry received its first event on ${String(firstEvent).slice(0, 10)}`,
    detail,
  }
}

export async function run() {
  const creds = credentials()

  if (!creds.org || !creds.project || !creds.token) {
    return {
      ok: null,
      summary: 'could not check: no Sentry credentials in this environment',
      detail: SETUP_HINT,
    }
  }

  try {
    return describe(await fetchProject(creds), creds)
  } catch (error) {
    return {
      ok: null,
      summary: `could not check: ${error.message}`,
      detail: SETUP_HINT,
    }
  }
}
