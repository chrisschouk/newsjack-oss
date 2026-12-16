import { describe, expect, it, vi } from 'vitest'
import { saveIdeaTool } from './save-idea'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const signal = new AbortController().signal

describe('save_idea', () => {
  it('is consequential: it writes a Post the browser should confirm first', () => {
    expect(saveIdeaTool(vi.fn()).annotations).toEqual({
      readOnlyHint: false,
      untrustedContentHint: false,
      consequentialHint: true,
    })
  })

  it('saves through the same schedule path the Post Library uses, with the session cookie', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      json({
        success: true,
        post: {
          id: 'post-1',
          status: 'scheduled',
          scheduled_for: '2026-09-06T08:00:00.000Z',
          platform: 'linkedin',
        },
      })
    )

    const result = (await saveIdeaTool(fetcher).execute(
      {
        content: 'A take on the vinyl delays.',
        platform: 'linkedin',
        title: 'Vinyl',
        ready_at: '2026-09-06T08:00:00Z',
      },
      { signal }
    )) as { saved: boolean; post: { id: string; readyAt: string }; next: string }

    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/settings/schedule')
    expect(init.credentials).toBe('same-origin')
    expect(init.signal).toBe(signal)
    expect(JSON.parse(init.body)).toEqual({
      action: 'schedule',
      content: 'A take on the vinyl delays.',
      platform: 'linkedin',
      title: 'Vinyl',
      scheduled_for: '2026-09-06T08:00:00Z',
    })
    expect(result.saved).toBe(true)
    expect(result.post).toEqual({
      id: 'post-1',
      platform: 'linkedin',
      status: 'scheduled',
      readyAt: '2026-09-06T08:00:00.000Z',
    })
    expect(result.next).toMatch(/Nothing is published/)
  })

  it('tells a signed-out agent to sign in rather than reporting an HTTP code', async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ error: 'Unauthorised' }, 401))
    await expect(
      saveIdeaTool(fetcher).execute({ content: 'x', platform: 'twitter' }, { signal })
    ).rejects.toThrow('Sign in')
  })

  it('validates before it sends', async () => {
    const fetcher = vi.fn()
    const tool = saveIdeaTool(fetcher)
    await expect(tool.execute({ platform: 'twitter' }, { signal })).rejects.toThrow(
      'content is required'
    )
    await expect(tool.execute({ content: 'x', platform: 'tiktok' }, { signal })).rejects.toThrow(
      'platform must be'
    )
    expect(fetcher).not.toHaveBeenCalled()
  })
})
