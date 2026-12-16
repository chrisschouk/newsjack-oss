import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cancelScheduledPost, releaseDuePosts, scheduledTime } from './post-lifecycle'

function chainResult(results: Array<{ data: unknown; error: null }>): SupabaseClient {
  const chains = results.map((result) => {
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'eq', 'in', 'lte', 'update', 'insert', 'order', 'limit']) {
      chain[method] = vi.fn(() => chain)
    }
    chain.maybeSingle = vi.fn(async () => result)
    chain.single = vi.fn(async () => result)
    chain.then = (resolve: (value: unknown) => void) => Promise.resolve(result).then(resolve)
    return chain
  })
  return { from: vi.fn(() => chains.shift()) } as unknown as SupabaseClient
}

describe('Post Lifecycle persistence', () => {
  it('rejects an invalid schedule before touching the store', () => {
    expect(() => scheduledTime('tomorrow-ish')).toThrow('valid date and time')
  })

  it('treats a repeated cancellation as an idempotent acknowledgement', async () => {
    const existing = {
      id: 'post-1',
      user_id: 'user-1',
      platform: 'linkedin',
      content: 'A Post',
      status: 'draft',
    }
    const supabase = chainResult([
      { data: null, error: null },
      { data: existing, error: null },
    ])

    await expect(cancelScheduledPost(supabase, 'user-1', 'post-1')).resolves.toEqual({
      post: existing,
      changed: false,
    })
  })

  it('moves due Posts with one conditional update', async () => {
    const ready = {
      id: 'post-1',
      user_id: 'user-1',
      platform: 'linkedin',
      content: 'A Post ready for approval',
      status: 'ready',
    }
    const supabase = chainResult([{ data: [ready], error: null }])

    await expect(releaseDuePosts(supabase, new Date('2026-09-04T12:00:00Z'))).resolves.toEqual([
      ready,
    ])
  })
})
