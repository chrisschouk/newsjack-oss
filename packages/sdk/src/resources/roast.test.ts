import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'

describe('RoastResource', () => {
  it('uses the authenticated roast_post operation', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        jsonrpc: '2.0',
        id: 1,
        result: {
          content: [{ type: 'text', text: 'Roast complete.' }],
          structuredContent: {
            overall_score: 82,
            verdict: 'The opening is generic.',
            rewrite: 'We scrapped the first mix two days before mastering.',
            scores: {
              hook: { score: 4, comment: 'Lead with the decision.' },
              voice: { score: 8, comment: 'The voice is specific.' },
            },
            timeliness: { matched_story: 'Release strategy changes' },
          },
        },
      })
    )
    const client = new NewsjackClient({ fetch: fetcher })

    const result = await client.roast.critique({
      draftText: 'We are excited to announce a new single.',
      platform: 'twitter',
    })

    expect(result.roastScore).toBe(82)
    expect(result.actionableFixes).toEqual(['Lead with the decision.'])
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      params: { name: 'roast_post' },
    })
  })
})
