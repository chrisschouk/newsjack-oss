import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Capture the row the mocked query should resolve with, and record the
// filter/table calls so we can assert the query is scoped by share_id.
let mockRow: unknown = null
const calls: { from?: string; select?: string; eq?: [string, string] } = {}

const maybeSingle = vi.fn(async () => ({ data: mockRow, error: null }))
const eq = vi.fn((col: string, val: string) => {
  calls.eq = [col, val]
  return { maybeSingle }
})
const select = vi.fn((cols: string) => {
  calls.select = cols
  return { eq }
})
const from = vi.fn((table: string) => {
  calls.from = table
  return { select }
})
const createClient = vi.fn((..._args: unknown[]) => ({ from }))

function validRoast() {
  const dimension = { score: 7, comment: 'Clear enough.' }
  return {
    overall_score: 70,
    scores: {
      hook: { ...dimension },
      brevity: { ...dimension },
      platform_fit: { ...dimension },
      voice: { ...dimension },
      trend_timeliness: { ...dimension },
    },
    timeliness: {
      status: 'fresh',
      matched_story: null,
      peaking_story: null,
      comment: 'The angle is current.',
    },
    verdict: 'Solid, with room to sharpen the opening.',
    rewrite: 'A clearer version of the post.',
  }
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClient(...args),
}))

import { getSharedRoast } from './roast-share'

const OLD_ENV = { ...process.env }

beforeEach(() => {
  mockRow = null
  calls.from = calls.select = undefined
  calls.eq = undefined
  createClient.mockClear()
  from.mockClear()
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
})

afterEach(() => {
  process.env = { ...OLD_ENV }
})

describe('getSharedRoast', () => {
  it('returns null without hitting the DB when env is not configured', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    expect(await getSharedRoast('abc')).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('returns null for an empty share id', async () => {
    expect(await getSharedRoast('')).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('rejects an over-long share id (guard against abuse) before querying', async () => {
    expect(await getSharedRoast('x'.repeat(65))).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('queries post_roasts scoped by share_id and returns the row', async () => {
    mockRow = {
      platform: 'twitter',
      post: 'hello world',
      overall_score: 71,
      roast: validRoast(),
      created_at: '2026-01-01T00:00:00Z',
    }
    const result = await getSharedRoast('share-123')
    expect(result).toEqual(mockRow)
    expect(calls.from).toBe('post_roasts')
    expect(calls.eq).toEqual(['share_id', 'share-123'])
  })

  it('returns null when no roast matches the share id', async () => {
    mockRow = null
    expect(await getSharedRoast('missing')).toBeNull()
    expect(createClient).toHaveBeenCalledTimes(1)
  })

  it('accepts a share id at the 64-character boundary', async () => {
    mockRow = {
      platform: 'linkedin',
      post: 'p',
      overall_score: 1,
      roast: validRoast(),
      created_at: 't',
    }
    expect(await getSharedRoast('y'.repeat(64))).not.toBeNull()
    expect(createClient).toHaveBeenCalledTimes(1)
  })
})
