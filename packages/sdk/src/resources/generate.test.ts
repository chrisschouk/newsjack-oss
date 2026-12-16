import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'

describe('GenerateResource', () => {
  it('creates a Jack through generate_post and preserves saved Post evidence', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        jsonrpc: '2.0',
        id: 1,
        result: {
          content: [{ type: 'text', text: 'Jack created.' }],
          structuredContent: {
            jack: { text: 'A specific industry take.', character_count: 25, slop: { score: 0 } },
            post: {
              id: 'post-1',
              story_id: 'story-1',
              platform: 'linkedin',
              format: 'take',
            },
          },
        },
      })
    )
    const client = new NewsjackClient({ fetch: fetcher })

    const post = await client.generate.post({
      storyId: 'story-1',
      platform: 'linkedin',
      style: 'take',
    })

    expect(post).toMatchObject({ id: 'post-1', content: 'A specific industry take.' })
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      method: 'tools/call',
      params: { name: 'generate_post' },
    })
  })

  it('fails explicitly for the old feedback route', async () => {
    const client = new NewsjackClient({ fetch: vi.fn() })
    await expect(
      client.generate.feedback({ generationId: 'post-1', rating: 'positive' })
    ).rejects.toThrow('not exposed')
  })
})
