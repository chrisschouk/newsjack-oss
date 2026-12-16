import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'

function operationResult(structuredContent: Record<string, unknown>): Response {
  return Response.json({
    jsonrpc: '2.0',
    id: 1,
    result: { content: [{ type: 'text', text: 'ok' }], structuredContent },
  })
}

describe('StoriesResource', () => {
  it('maps the compatibility method onto list_stories', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      operationResult({
        count: 1,
        stories: [
          {
            id: 'story-1',
            title: 'Spotify changes its discovery tools',
            url: 'https://example.com/story-1',
            source_name: 'Example Music',
            summary: 'A change.',
            relevance_score: 0.88,
            detected_at: '2026-09-04T10:00:00Z',
            metadata: { industry: 'streaming' },
          },
        ],
      })
    )
    const client = new NewsjackClient({ fetch: fetcher })

    const result = await client.stories.list({ limit: 10, minRelevance: 0.7 })

    expect(result.stories[0]).toMatchObject({
      id: 'story-1',
      source: 'Example Music',
      relevanceScore: 0.88,
    })
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      method: 'tools/call',
      params: { name: 'list_stories', arguments: { limit: 10, min_relevance: 0.7 } },
    })
  })

  it('does not silently pretend unsupported filters ran', async () => {
    const fetcher = vi.fn()
    const client = new NewsjackClient({ fetch: fetcher })
    await expect(client.stories.list({ search: 'Spotify' })).rejects.toThrow('not supported')
    expect(fetcher).not.toHaveBeenCalled()
  })
})
