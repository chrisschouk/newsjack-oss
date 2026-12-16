/**
 * Tests for PATCH /api/content/[id].
 *
 * The Supabase client is stubbed at the module boundary and the real
 * lib/edit-post runs underneath, so these cover the HTTP contract and the
 * orchestration together: who is refused, with what status, and what reaches
 * the database when nobody is refused.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

const db = vi.hoisted(() => ({
  postId: '11111111-1111-4111-8111-111111111111',
  savedAt: '2026-08-31T09:15:00.000Z',
  user: null as { id: string } | null,
  post: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    function chain(read: unknown) {
      const obj: Record<string, unknown> = {}
      obj.select = () => obj
      obj.eq = () => obj
      obj.single = async () => read
      obj.update = (payload: Record<string, unknown>) => {
        db.updates.push(payload)
        const write: Record<string, unknown> = {}
        write.eq = () => write
        write.select = () => write
        write.single = async () => ({
          data: {
            id: db.postId,
            content: payload.content,
            updated_at: db.savedAt,
            refine_count: db.post?.refine_count ?? 0,
            original_content: payload.original_content,
          },
          error: null,
        })
        return write
      }
      return obj
    }

    return {
      auth: { getUser: async () => ({ data: { user: db.user } }) },
      from: () =>
        chain(
          db.post ? { data: db.post, error: null } : { data: null, error: { message: 'gone' } }
        ),
    }
  },
}))

import { PATCH } from './route'

const GENERATED = 'Spotify cut the podcast team this morning.'

function patch(id: string, body: unknown) {
  const request = new NextRequest(`http://localhost:3000/api/content/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return PATCH(request, { params: Promise.resolve({ id }) })
}

beforeEach(() => {
  db.user = { id: 'user-1' }
  db.post = {
    id: db.postId,
    platform: 'linkedin',
    content: GENERATED,
    original_content: null,
    refine_count: 0,
  }
  db.updates = []
})

describe('PATCH /api/content/[id]', () => {
  it('refuses a caller who is not signed in', async () => {
    db.user = null
    const response = await patch(db.postId, { content: 'Mine now.' })

    expect(response.status).toBe(401)
    expect(db.updates).toHaveLength(0)
  })

  it("refuses a post that is not the caller's", async () => {
    // The read is scoped .eq(id).eq(user_id), so somebody else's post comes
    // back as nothing at all rather than as a row to be refused later.
    db.post = null
    const response = await patch(db.postId, { content: 'Not mine.' })

    expect(response.status).toBe(404)
    expect(db.updates).toHaveLength(0)
  })

  it('refuses a body with no content in it', async () => {
    const response = await patch(db.postId, { text: 'wrong field' })
    expect(response.status).toBe(400)
    expect(db.updates).toHaveLength(0)
  })

  it('refuses a body that is not JSON', async () => {
    const response = await patch(db.postId, 'not-json-at-all')
    expect(response.status).toBe(400)
  })

  it('refuses an id that is not a post id', async () => {
    const response = await patch('not-a-uuid', { content: 'Mine.' })
    expect(response.status).toBe(404)
    expect(db.updates).toHaveLength(0)
  })

  it('refuses empty text', async () => {
    const response = await patch(db.postId, { content: '  ' })
    expect(response.status).toBe(400)
    expect(db.updates).toHaveLength(0)
  })

  it('saves the text and returns the row with a fresh score', async () => {
    const typed = 'Spotify cut the team — again. Pitch the orphans Monday.'
    const response = await patch(db.postId, { content: typed })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.content).toBe(typed)
    expect(body.updatedAt).toBe(db.savedAt)
    expect(body.slop).toMatchObject({ repaired: false })
    expect(typeof body.slop.score).toBe('number')
    // Character for character, em dash included.
    expect(db.updates[0].content).toBe(typed)
  })

  it('leaves the refine allowance alone', async () => {
    db.post = { ...db.post!, refine_count: 3 }
    const response = await patch(db.postId, { content: 'Edited by hand.' })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.refineCount).toBe(3)
    expect(Object.keys(db.updates[0])).toEqual(['content', 'original_content'])
  })

  it('captures the original on the first edit', async () => {
    const response = await patch(db.postId, { content: 'My own words.' })
    const body = await response.json()

    expect(db.updates[0].original_content).toBe(GENERATED)
    expect(body.canRevert).toBe(true)
  })
})
