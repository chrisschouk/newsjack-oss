#!/usr/bin/env node
/**
 * Which production routes have answered 5xx in the last 24 hours?
 *
 * Why this exists. On 1 Sep 2026 `/api/engine/scan` had returned 504
 * thirty-three times in a day and nothing in the repo could say so. It took
 * inventing a Vercel log query grouped by status code, then by path. On 6 Sep
 * the same question, asked the same bespoke way, found `/api/engine/community`
 * returning 500 on three of the four runs the log held, all on the same
 * duplicate key. Both routes are crons: no person is waiting on them, so the
 * only witness to a failure is the log, and the log answers nobody who does
 * not ask. It also keeps about a day on this plan, so the 24-hour window is
 * the whole of it: anything older is gone, and "for a week" is never a claim
 * this probe can make.
 *
 * This is the question TOT-406 asked for, left behind under the accretion rule
 * in docs/system/DESIGN.md. It reads the same request log `vercel logs` reads,
 * through the endpoint that command calls (visible with `vercel logs --debug`;
 * it is not in the public REST reference, and the documented per-deployment
 * `runtime-logs` route is a live stream that starts now, not a window). If
 * Vercel moves it, this reports "cannot tell" with the status, never a healthy
 * production.
 *
 *   FALSE  any 5xx in the window, grouped by route with counts and the last
 *          error line, so the next step is a fix rather than a query
 *   ok     no 5xx in the window
 *   ?      no VERCEL_TOKEN, or Vercel would not answer
 *
 * Deliberately not fed a token in CI: a fault in production's last 24 hours
 * is not a reason to block the pull request that fixes it.
 */

const WINDOW_MS = 24 * 60 * 60 * 1000
/** Fifty rows a page; past this many pages the answer is "a lot" and the count says so. */
const PAGE_CAP = 10
const REQUEST_TIMEOUT_MS = 30_000

export const meta = {
  id: 'route-health',
  question: 'Has any production route answered 5xx in the last 24 hours?',
  reads: 'Vercel request logs (production, 5xx only)',
  cost: 'cheap',
}

/** The URL `vercel logs --environment production --status-code 5xx --since 24h` fetches. */
export function requestLogsUrl({ projectId, teamId, startDate, endDate, page }) {
  const params = new URLSearchParams({
    projectId,
    ownerId: teamId,
    teamId,
    page: String(page),
    startDate: String(startDate),
    endDate: String(endDate),
    environment: 'production',
    statusCode: '5xx',
  })
  return `https://vercel.com/api/logs/request-logs?${params}`
}

/**
 * Every 5xx row in the window, paginated until Vercel says there are no more
 * or the page cap is hit. `truncated` is true when the cap stopped it.
 */
export async function fetchServerErrors({
  token,
  projectId,
  teamId,
  now = Date.now(),
  fetchImpl = fetch,
  pageCap = PAGE_CAP,
}) {
  const rows = []
  for (let page = 0; page < pageCap; page += 1) {
    const url = requestLogsUrl({
      projectId,
      teamId,
      startDate: now - WINDOW_MS,
      endDate: now,
      page,
    })
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      const err = new Error(`Vercel answered ${res.status} for the request log`)
      err.status = res.status
      throw err
    }
    const body = await res.json()
    rows.push(...(body.rows ?? []))
    if (!body.hasMoreRows) return { rows, truncated: false }
  }
  return { rows, truncated: true }
}

function firstLine(text) {
  return String(text ?? '')
    .split('\n')[0]
    .trim()
    .slice(0, 140)
}

/** 5xx rows grouped by route, worst first, each with the most recent error line. */
export function groupByRoute(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = row.route || row.requestPath || '(unknown route)'
    const group = groups.get(key) ?? {
      route: key,
      count: 0,
      statuses: {},
      lastAt: '',
      lastMessage: '',
    }
    group.count += 1
    const status = String(row.statusCode ?? '5xx')
    group.statuses[status] = (group.statuses[status] ?? 0) + 1
    const at = String(row.timestamp ?? '')
    if (at >= group.lastAt) {
      group.lastAt = at
      const message = (row.logs ?? []).map((log) => log.message).find(Boolean)
      group.lastMessage = firstLine(message)
    }
    groups.set(key, group)
  }
  return Array.from(groups.values()).sort((a, b) => b.count - a.count)
}

function describeGroup(group) {
  const statuses = Object.entries(group.statuses)
    .map(([status, count]) => `${status} ×${count}`)
    .join(', ')
  const when = group.lastAt ? `, last ${group.lastAt.replace('T', ' ').slice(0, 16)} UTC` : ''
  const message = group.lastMessage ? `\n          ${group.lastMessage}` : ''
  return `${group.route}: ${statuses}${when}${message}`
}

/** Turn the grouped rows into the probe's verdict. */
export function assess(groups, { truncated = false } = {}) {
  if (groups.length === 0) {
    return {
      ok: true,
      summary: 'no production route answered 5xx in the last 24 hours',
      detail: [],
    }
  }
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  const detail = groups.map(describeGroup)
  if (truncated) detail.push(`stopped counting after ${total} rows; there are more`)
  detail.push('Full lines: vercel logs --environment production --status-code 5xx --since 24h')
  return {
    ok: false,
    summary: `${total}${truncated ? '+' : ''} 5xx response(s) across ${groups.length} route(s) in the last 24 hours`,
    detail,
  }
}

export async function run() {
  const token = process.env.VERCEL_TOKEN
  if (!token) {
    return {
      ok: null,
      summary: 'could not check: VERCEL_TOKEN not set',
      detail: [
        'A token from https://vercel.com/account/tokens with access to the team that owns the project.',
        'Locally in .env; deliberately not in CI, see the header of this probe.',
      ],
    }
  }

  // The Vercel project and team this checkout deploys to, from .env.
  const projectId = process.env.VERCEL_PROJECT_ID
  const teamId = process.env.VERCEL_TEAM_ID
  if (!projectId || !teamId) {
    return {
      ok: null,
      summary: 'could not check: VERCEL_PROJECT_ID or VERCEL_TEAM_ID not set',
      detail: ['Both are on the project settings page in Vercel. Put them in .env.'],
    }
  }

  let fetched
  try {
    fetched = await fetchServerErrors({ token, projectId, teamId })
  } catch (err) {
    const status = err?.status ? ` (${err.status})` : ''
    return {
      ok: null,
      summary: `could not check: ${err instanceof Error ? err.message : String(err)}`,
      detail: [
        `Vercel would not answer${status}. A 401 or 403 means the token is dead or lacks the team;`,
        'a 404 means the request-log endpoint moved (compare `vercel logs --debug`).',
      ],
    }
  }

  return assess(groupByRoute(fetched.rows), { truncated: fetched.truncated })
}
