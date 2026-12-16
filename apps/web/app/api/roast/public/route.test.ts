import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  runRoast: vi.fn(),
  fetchBriefingTrendContext: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/roast', () => ({
  ROAST_POST_MAX_LENGTH: 3000,
  buildRoastPrompt: vi.fn(() => ({ system: 'system', user: 'prompt' })),
  describeRoastError: vi.fn(() => ({
    status: 500,
    clientMessage: 'Roast failed',
    logDetail: 'failure',
  })),
  fetchBriefingTrendContext: mocks.fetchBriefingTrendContext,
  runRoast: mocks.runRoast,
}))

import { POST } from './route'

const roast = {
  overall_score: 70,
  scores: {},
  timeliness: { status: 'fresh', matched_story: null, peaking_story: null, comment: 'Fresh.' },
  verdict: 'Sharper opening needed.',
  rewrite: 'A'.repeat(150),
}

function request(body: unknown) {
  return new NextRequest('https://newsjack.cc/api/roast/public', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.8' },
    body: JSON.stringify(body),
  })
}

function database(result: { data: string | null; error: unknown }, saveError: unknown = null) {
  const rpc = vi.fn().mockResolvedValue(result)
  const insert = vi.fn().mockResolvedValue({ error: saveError })
  mocks.createClient.mockReturnValue({ rpc, from: vi.fn(() => ({ insert })) })
  return { rpc, insert }
}

/** The success path streams newline-delimited JSON; this reads it all back. */
async function collectEvents(response: Response): Promise<Record<string, unknown>[]> {
  const text = await response.text()
  return text
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line))
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://database.example'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role'
  mocks.fetchBriefingTrendContext.mockResolvedValue([])
  mocks.runRoast.mockResolvedValue(roast)
})

describe('public roast allowance', () => {
  it('rejects invalid input before claiming model capacity', async () => {
    const db = database({ data: 'ok', error: null })
    const response = await POST(request({ post: '', platform: 'twitter' }))
    expect(response.status).toBe(400)
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('uses the atomic database claim and stops at the per-IP limit', async () => {
    const db = database({ data: 'ip_limit', error: null })
    const response = await POST(request({ post: 'A real draft.', platform: 'linkedin' }))

    expect(response.status).toBe(429)
    expect(db.rpc).toHaveBeenCalledWith('claim_public_roast', {
      p_ip_hash: expect.any(String),
      p_per_ip_limit: 2,
      p_global_limit: 200,
    })
    expect(mocks.runRoast).not.toHaveBeenCalled()
  })

  it('fails closed when the allowance cannot be claimed', async () => {
    database({ data: null, error: { message: 'RPC unavailable' } })
    const response = await POST(request({ post: 'A real draft.', platform: 'twitter' }))
    expect(response.status).toBe(503)
    expect(mocks.runRoast).not.toHaveBeenCalled()
  })

  it('streams the real stages in order before the result, and only advertises a saved share card', async () => {
    const db = database({ data: 'ok', error: null })
    const response = await POST(request({ post: 'A real draft.', platform: 'twitter' }))

    expect(response.status).toBe(200)
    const events = await collectEvents(response)

    // The allowance claim already happened before streaming started, so the
    // first two events are the two real awaits left in the handler: reading
    // the news feed, then calling the model.
    expect(events[0]).toEqual({ type: 'stage', stage: 'news' })
    expect(events[1]).toEqual({ type: 'stage', stage: 'writing' })

    const result = events.at(-1) as Record<string, unknown> & { roast: { rewrite: string } }
    expect(result.type).toBe('result')
    expect(db.insert).toHaveBeenCalled()
    expect(result.rewriteTruncated).toBe(true)
    expect(result.roast.rewrite).toHaveLength(121)
    expect(result.shareId).toEqual(expect.any(String))
  })

  it('signals a mid-stream failure as an error event, since the 200 is already committed', async () => {
    database({ data: 'ok', error: null })
    mocks.runRoast.mockRejectedValue(new Error('model exploded'))

    const response = await POST(request({ post: 'A real draft.', platform: 'twitter' }))
    expect(response.status).toBe(200)

    const events = await collectEvents(response)
    expect(events.at(-1)).toEqual({ type: 'error', error: 'Roast failed' })
  })
})
