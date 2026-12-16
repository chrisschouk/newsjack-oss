import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { publishContent, type ContentRow } from './publish'
import { LinkedInError } from './linkedin'
import type { AccountWithToken } from './accounts'

/**
 * A Supabase stand-in that models the one behaviour these tests are about: the
 * claiming update matches a row only while the draft is neither 'publishing'
 * nor 'posted'. Everything else is bookkeeping so the assertions can read the
 * resulting row.
 */
function stubSupabase(initial: Partial<ContentRow> = {}, failPostedWrite = false) {
  const row: ContentRow = {
    id: 'content-1',
    user_id: 'user-1',
    platform: 'linkedin',
    content: 'Spotify opened its playlist tools. Here is what it means for pluggers.',
    status: 'draft',
    published_url: null,
    story_id: null,
    ...initial,
  }

  const state = {
    row,
    attempts: [] as Record<string, unknown>[],
    updates: [] as Record<string, unknown>[],
  }

  const client = {
    from(table: string) {
      if (table === 'social_publish_attempts') {
        return {
          insert(values: Record<string, unknown>) {
            state.attempts.push(values)
            return Promise.resolve({ error: null })
          },
        }
      }

      return {
        update(values: Record<string, unknown>) {
          const filters: Array<[string, string]> = []
          const excluded: string[] = []
          const builder = {
            eq(_col: string, val: string) {
              filters.push([_col, val])
              return builder
            },
            neq(_col: string, val: string) {
              excluded.push(val)
              return builder
            },
            select() {
              return builder
            },
            maybeSingle() {
              // The claim: matches only if the row's current status is not one
              // of the excluded ones.
              if (excluded.includes(state.row.status)) {
                return Promise.resolve({ data: null, error: null })
              }
              Object.assign(state.row, values)
              state.updates.push(values)
              return Promise.resolve({ data: { ...state.row }, error: null })
            },
            then(resolve: (v: { error: null | { message: string } }) => void) {
              // A bare update with no select (the release path).
              if (failPostedWrite && values.status === 'posted') {
                return Promise.resolve({ error: { message: 'write unavailable' } }).then(resolve)
              }
              Object.assign(state.row, values)
              state.updates.push(values)
              return Promise.resolve({ error: null }).then(resolve)
            },
          }
          return builder
        },
        select() {
          const builder = {
            eq() {
              return builder
            },
            maybeSingle() {
              return Promise.resolve({ data: { ...state.row }, error: null })
            },
          }
          return builder
        },
      }
    },
  } as unknown as SupabaseClient

  return { client, state }
}

const ACCOUNT: AccountWithToken = {
  id: 'account-1',
  provider: 'linkedin',
  providerAccountId: 'li-abc',
  accessToken: 'token-xyz',
  displayName: 'Chris',
}

const loadAccount = async () => ACCOUNT
const publisher = vi.fn(async () => ({
  postId: 'urn:li:share:99',
  url: 'https://www.linkedin.com/feed/update/urn:li:share:99/',
}))

describe('publishContent', () => {
  it('publishes a draft and records where it went', async () => {
    const { client, state } = stubSupabase()
    const send = vi.fn(async () => ({ postId: 'urn:li:share:99', url: 'https://li/99' }))

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.ok).toBe(true)
    expect(outcome.url).toBe('https://li/99')
    expect(state.row.status).toBe('posted')
    expect(state.row.published_url).toBe('https://li/99')
    expect(state.attempts[0]).toMatchObject({ succeeded: true, published_url: 'https://li/99' })
  })

  it('does not claim clean success when LinkedIn accepted but its receipt was not stored', async () => {
    const { client, state } = stubSupabase({}, true)
    const send = vi.fn(async () => ({ postId: 'urn:li:share:99', url: 'https://li/99' }))

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome).toMatchObject({
      ok: false,
      failure: 'recording-error',
      retryable: false,
      url: 'https://li/99',
    })
    expect(state.row.status).toBe('publishing')
    expect(state.attempts[0]).toMatchObject({ succeeded: true, published_url: 'https://li/99' })
  })

  it('sends the post as the connected member, with the post text', async () => {
    const { client } = stubSupabase({ content: 'A specific take.' })
    const send = vi.fn(async () => ({ postId: 'p', url: 'u' }))

    await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(send).toHaveBeenCalledWith({
      accessToken: 'token-xyz',
      articleTitle: null,
      authorUrn: 'urn:li:person:li-abc',
      text: 'A specific take.',
    })
  })

  // The point of the whole module: a post cannot go out twice.
  it('refuses a draft that has already been posted', async () => {
    const { client } = stubSupabase({
      status: 'posted',
      published_url: 'https://li/existing',
    })
    const send = vi.fn()

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.ok).toBe(false)
    expect(outcome.failure).toBe('already-posted')
    expect(outcome.url).toBe('https://li/existing')
    expect(send).not.toHaveBeenCalled()
  })

  it('lets only one of two concurrent publishes through', async () => {
    // Two clicks on the Post button. The claim is the lock, so the second
    // request must find nothing to claim rather than publishing again.
    const { client, state } = stubSupabase()
    let inFlight = 0
    let maxInFlight = 0
    const send = vi.fn(async () => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 10))
      inFlight -= 1
      return { postId: 'p', url: 'https://li/1' }
    })

    const both = await Promise.all([
      publishContent({
        supabase: client,
        userId: 'user-1',
        contentId: 'content-1',
        publisher: send,
        loadAccount,
      }),
      publishContent({
        supabase: client,
        userId: 'user-1',
        contentId: 'content-1',
        publisher: send,
        loadAccount,
      }),
    ])

    expect(send).toHaveBeenCalledTimes(1)
    expect(maxInFlight).toBe(1)
    expect(both.filter((o) => o.ok)).toHaveLength(1)
    expect(both.find((o) => !o.ok)?.failure).toBe('in-flight')
    expect(state.row.status).toBe('posted')
  })

  it('will not publish a post written for another platform', async () => {
    const { client, state } = stubSupabase({ platform: 'twitter' })
    const send = vi.fn()

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.failure).toBe('wrong-platform')
    expect(send).not.toHaveBeenCalled()
    // The claim is released, so the draft is not stranded in 'publishing'.
    expect(state.row.status).toBe('draft')
  })

  it('releases the claim when no account is connected', async () => {
    const { client, state } = stubSupabase()

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher,
      loadAccount: async () => null,
    })

    expect(outcome.failure).toBe('not-connected')
    expect(state.row.status).toBe('draft')
  })

  it('marks the draft failed with the platform message when LinkedIn rejects it', async () => {
    const { client, state } = stubSupabase()
    const send = vi.fn(async () => {
      throw new LinkedInError('LinkedIn is rate limiting this account.', { retryable: true })
    })

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.ok).toBe(false)
    expect(outcome.retryable).toBe(true)
    expect(state.row.status).toBe('failed')
    expect(state.attempts[0]).toMatchObject({ succeeded: false })
  })

  it('reports a dead connection as needing a reconnect, not as a retry', async () => {
    const { client } = stubSupabase()
    const send = vi.fn(async () => {
      throw new LinkedInError('Token rejected', { needsReconnect: true })
    })

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.failure).toBe('needs-reconnect')
    expect(outcome.retryable).toBe(false)
  })

  it('never leaves a draft stuck in publishing after a failure', async () => {
    // A row left in 'publishing' can never be claimed again, so a transient
    // failure would take the draft out of circulation permanently.
    const { client, state } = stubSupabase()
    const send = vi.fn(async () => {
      throw new Error('socket hang up')
    })

    await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(state.row.status).not.toBe('publishing')
  })

  it('publishes a draft that the scheduler has marked ready', async () => {
    const { client } = stubSupabase({ status: 'ready' })
    const send = vi.fn(async () => ({ postId: 'p', url: 'https://li/2' }))

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.ok).toBe(true)
  })

  it('lets a failed draft be published again once the problem is fixed', async () => {
    const { client } = stubSupabase({ status: 'failed' })
    const send = vi.fn(async () => ({ postId: 'p', url: 'https://li/3' }))

    const outcome = await publishContent({
      supabase: client,
      userId: 'user-1',
      contentId: 'content-1',
      publisher: send,
      loadAccount,
    })

    expect(outcome.ok).toBe(true)
  })
})
