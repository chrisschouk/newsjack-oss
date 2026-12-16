import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- plain .mjs probe, no type declarations
import {
  assess,
  fetchServerErrors,
  groupByRoute,
  meta,
  requestLogsUrl,
  run,
} from './route-health.mjs'

type Row = {
  requestPath: string
  route?: string
  statusCode: number
  timestamp: string
  logs?: { level: string; message: string }[]
}

const communityRow = (timestamp: string): Row => ({
  requestPath: '/api/engine/community',
  route: '/api/engine/community',
  statusCode: 500,
  timestamp,
  logs: [
    {
      level: 'error',
      message:
        "Community cron error: {\n  code: '23505',\n  message: 'duplicate key value violates unique constraint'\n}",
    },
  ],
})

function stubPages(pages: Array<{ rows: Row[]; hasMoreRows: boolean }>, status = 200) {
  const fetchMock = vi.fn(async () => {
    const page = pages.shift() ?? { rows: [], hasMoreRows: false }
    return { ok: status === 200, status, json: async () => page }
  })
  return fetchMock
}

describe('route-health probe', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('asks a question and is cheap', () => {
    expect(meta.id).toBe('route-health')
    expect(meta.cost).toBe('cheap')
    expect(meta.question).toMatch(/\?$/)
  })

  it('fetches the window vercel logs fetches, production and 5xx only', () => {
    const url = new URL(
      requestLogsUrl({ projectId: 'prj_x', teamId: 'team_y', startDate: 1, endDate: 2, page: 0 })
    )
    expect(url.origin + url.pathname).toBe('https://vercel.com/api/logs/request-logs')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      projectId: 'prj_x',
      teamId: 'team_y',
      ownerId: 'team_y',
      environment: 'production',
      statusCode: '5xx',
      startDate: '1',
      endDate: '2',
    })
  })

  it('walks every page Vercel offers and stops when it says there are no more', async () => {
    const fetchMock = stubPages([
      { rows: [communityRow('2026-09-06T02:17:42.137Z')], hasMoreRows: true },
      { rows: [communityRow('2026-09-05T20:17:42.170Z')], hasMoreRows: false },
    ])
    const { rows, truncated } = await fetchServerErrors({ token: 't', fetchImpl: fetchMock })
    expect(rows).toHaveLength(2)
    expect(truncated).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('says so when the page cap stopped it rather than pretending the count is complete', async () => {
    const fetchMock = stubPages([
      { rows: [communityRow('2026-09-06T02:17:42.137Z')], hasMoreRows: true },
      { rows: [communityRow('2026-09-06T01:17:42.137Z')], hasMoreRows: true },
    ])
    const { rows, truncated } = await fetchServerErrors({
      token: 't',
      fetchImpl: fetchMock,
      pageCap: 2,
    })
    expect(rows).toHaveLength(2)
    expect(truncated).toBe(true)
  })

  it('groups by route, worst first, and keeps the most recent error line', () => {
    const groups = groupByRoute([
      communityRow('2026-09-05T20:17:42.170Z'),
      {
        requestPath: '/briefings/2026-09-01',
        route: '/briefings/[date]',
        statusCode: 504,
        timestamp: '2026-09-06T01:00:00Z',
      },
      communityRow('2026-09-06T02:17:42.137Z'),
    ])
    expect(groups.map((g: { route: string }) => g.route)).toEqual([
      '/api/engine/community',
      '/briefings/[date]',
    ])
    expect(groups[0].count).toBe(2)
    expect(groups[0].statuses).toEqual({ '500': 2 })
    expect(groups[0].lastAt).toBe('2026-09-06T02:17:42.137Z')
    expect(groups[0].lastMessage).toBe('Community cron error: {')
    expect(groups[1].statuses).toEqual({ '504': 1 })
  })

  it('is FALSE on any 5xx and names the route, the count and the fix path', () => {
    const verdict = assess(groupByRoute([communityRow('2026-09-06T02:17:42.137Z')]))
    expect(verdict.ok).toBe(false)
    expect(verdict.summary).toMatch(/1 5xx response\(s\) across 1 route\(s\)/)
    expect(verdict.detail[0]).toMatch(
      /^\/api\/engine\/community: 500 ×1, last 2026-09-06 02:17 UTC/
    )
    expect(verdict.detail.at(-1)).toMatch(/vercel logs/)
  })

  it('is ok when the window is clean', () => {
    const verdict = assess(groupByRoute([]))
    expect(verdict.ok).toBe(true)
    expect(verdict.summary).toMatch(/no production route answered 5xx/)
  })

  it('cannot tell without a token, and never reads that as healthy', async () => {
    vi.stubEnv('VERCEL_TOKEN', '')
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/VERCEL_TOKEN not set/)
  })

  it('cannot tell without the project and team ids', async () => {
    vi.stubEnv('VERCEL_TOKEN', 'live')
    vi.stubEnv('VERCEL_PROJECT_ID', '')
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/VERCEL_PROJECT_ID or VERCEL_TEAM_ID not set/)
  })

  it('cannot tell when Vercel refuses the token, and says which status came back', async () => {
    vi.stubEnv('VERCEL_TOKEN', 'dead')
    vi.stubEnv('VERCEL_PROJECT_ID', 'prj_test')
    vi.stubEnv('VERCEL_TEAM_ID', 'team_test')
    vi.stubGlobal('fetch', stubPages([], 403))
    const result = await run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/Vercel answered 403/)
  })
})
