import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  assess,
  countFromContentRange,
  futureStoriesPath,
  meta,
  run,
  // @ts-expect-error -- plain .mjs probe, no type declarations
} from './detected-at-sane.mjs'

const NOW = Date.parse('2026-09-06T08:00:00Z')

const webinar = {
  id: '71f8140a-9449-40eb-8204-662fb6d0fe60',
  source_name: 'Content Marketing Institute',
  detected_at: '2026-09-16T18:00:00+00:00',
  metadata: { industry: 'marketing' },
}

function stubSupabase(rows: unknown[], contentRange: string, status = 200) {
  const fetchMock = vi.fn(async () => ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-range': contentRange }),
    json: async () => rows,
  }))
  return fetchMock
}

describe('detected-at-sane probe', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('asks a question and is cheap', () => {
    expect(meta.id).toBe('detected-at-sane')
    expect(meta.cost).toBe('cheap')
    expect(meta.question).toMatch(/\?$/)
  })

  it('asks for the newest rows past the five-minute grace window, with an exact count', () => {
    const params = new URLSearchParams(futureStoriesPath(NOW).split('?')[1])
    expect(params.get('detected_at')).toBe('gt.2026-09-06T08:05:00.000Z')
    expect(params.get('order')).toBe('detected_at.desc')
    expect(params.get('limit')).toBe('5')
  })

  it('reads the exact count out of the content-range header', () => {
    expect(countFromContentRange('0-4/7')).toBe(7)
    expect(countFromContentRange('*/0')).toBe(0)
    expect(countFromContentRange(null)).toBeNull()
  })

  it('is FALSE with the rows, how far ahead they are, and which lane wrote them', () => {
    const verdict = assess([webinar], 4, NOW)
    expect(verdict.ok).toBe(false)
    expect(verdict.summary).toBe('4 story row(s) are dated in the future')
    expect(verdict.detail[0]).toBe(
      '71f8140a  2026-09-16T18:00Z  (+10d, scan, Content Marketing Institute)'
    )
    expect(verdict.detail.join('\n')).toMatch(/clamp_future_detected_at/)
  })

  it('is ok when nothing is dated ahead', () => {
    expect(assess([], 0, NOW).ok).toBe(true)
  })

  it('cannot tell without database credentials', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    vi.resetModules()
    // @ts-expect-error -- plain .mjs probe, no type declarations
    const fresh = await import('./detected-at-sane.mjs')
    const result = await fresh.run()
    expect(result.ok).toBeNull()
    expect(result.summary).toMatch(/not set/)
  })

  it('runs the query with the service key and an exact count', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
    vi.resetModules()
    // @ts-expect-error -- plain .mjs probe, no type declarations
    const fresh = await import('./detected-at-sane.mjs')
    const fetchMock = stubSupabase([webinar], '0-0/4')
    const result = await fresh.run({ fetchImpl: fetchMock, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.summary).toMatch(/^4 story row/)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/^https:\/\/example\.supabase\.co\/rest\/v1\/stories\?/)
    expect((init.headers as Record<string, string>).Prefer).toBe('count=exact')
  })
})
