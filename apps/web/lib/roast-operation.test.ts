import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { roastPost, RoastLimitError } from './roast-operation'

function store(): SupabaseClient {
  const subscription = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: { tier: 'free' }, error: null })),
  }
  const limits = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn(async () => ({ data: { roasts_per_day: 3 }, error: null })),
  }
  const save = {
    insert: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    single: vi.fn(async () => ({ data: { id: 'roast-1' }, error: null })),
  }
  return {
    from: vi.fn((table: string) =>
      table === 'subscriptions' ? subscription : table === 'tier_limits' ? limits : save
    ),
  } as unknown as SupabaseClient
}

const modelRoast = {
  overall_score: 70,
  scores: {
    hook: { score: 7, comment: 'Specific.' },
    brevity: { score: 7, comment: 'Tight.' },
    platform_fit: { score: 7, comment: 'Fits.' },
    voice: { score: 7, comment: 'Clear.' },
    trend_timeliness: { score: 7, comment: 'Current.' },
  },
  timeliness: {
    status: 'fresh',
    matched_story: null,
    peaking_story: null,
    comment: 'Current.',
  },
  verdict: 'Useful, with room to sharpen.',
  rewrite: 'A sharper Post with a concrete opening.',
}

describe('roastPost', () => {
  it('claims allowance, builds the full prompt, and stores evidence', async () => {
    const claimRoast = vi.fn(async () => 1)
    const complete = vi.fn(async (options) => ({
      text: JSON.stringify(modelRoast),
      model: 'test',
      provider: 'openrouter' as const,
    }))

    const result = await roastPost(store(), 'user-1', 'A draft Post', 'linkedin', 'agent', {
      claimRoast,
      loadTrendContext: async () => [],
      complete,
      shareId: () => 'share-1',
    })

    expect(claimRoast).toHaveBeenCalledWith('user-1')
    expect(complete.mock.calls[0][0].prompt).toContain('A draft Post')
    expect(complete.mock.calls[0][0].prompt).toContain('LinkedIn')
    expect(result).toMatchObject({ roastId: 'roast-1', shareId: 'share-1', usage: { used: 1 } })
  })

  it('does not call a model after the allowance is refused', async () => {
    const complete = vi.fn()
    await expect(
      roastPost(store(), 'user-1', 'A draft Post', 'twitter', 'agent', {
        claimRoast: async () => -1,
        loadTrendContext: async () => [],
        complete,
      })
    ).rejects.toThrow(RoastLimitError)
    expect(complete).not.toHaveBeenCalled()
  })
})
