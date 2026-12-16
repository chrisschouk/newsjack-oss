import { describe, it, expect, vi } from 'vitest'
import { fetchGitHubItems } from './github'

const githubFixture = {
  items: [
    {
      title: 'Spotify/backstage discussion: playlist algorithm docs',
      issue: { type: 'issue' },
      html_url: 'https://github.com/spotify/backstage/issues/1234',
      comments: 34,
      created_at: '2026-08-18T09:00:00Z',
    },
    {
      title: 'react-music-player: "PR: add royalty-safe streaming"',
      issue: { type: 'pull_request' },
      html_url: 'https://github.com/example/react-music-player/pull/88',
      comments: 7,
      created_at: '2026-08-16T14:00:00Z',
    },
  ],
}

describe('fetchGitHubItems', () => {
  it('maps GitHub issue/PR search results into normalised items', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(githubFixture), { status: 200 }))
    )
    const items = await fetchGitHubItems()
    expect(items.length).toBe(2)
    expect(items[0]).toMatchObject({
      title: 'Spotify/backstage discussion: playlist algorithm docs',
      sourceLabel: 'GitHub',
      comments: 34,
      publishedAt: '2026-08-18T09:00:00Z',
    })
    expect(items[0].url).toContain('github.com')
    vi.unstubAllGlobals()
  })

  it('requests the public search API without any auth headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(githubFixture), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchGitHubItems()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('api.github.com/search/issues')
    expect(init.headers).not.toHaveProperty('authorization')
    vi.unstubAllGlobals()
  })

  it('treats a 403 as an empty result rather than failing the run', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('rate limit', { status: 403 })))
    const items = await fetchGitHubItems()
    expect(items).toEqual([])
    vi.unstubAllGlobals()
  })
})