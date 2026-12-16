import { describe, expect, it, vi } from 'vitest'
import { exportJackToTap } from './tap-export'

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status })
}

describe('exportJackToTap', () => {
  it('creates a draft campaign, writes the Jack, and returns provider evidence', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ campaign: { id: 'campaign-1' } }, 201))
      .mockResolvedValueOnce(jsonResponse({ campaign: { id: 'campaign-1', goal: 'stored' } }))

    const receipt = await exportJackToTap({
      apiKey: 'tap_ak_test',
      title: 'Royalty change',
      jack: 'The terms changed today.',
      platform: 'linkedin',
      fetcher,
      baseUrl: 'https://tap.example/api/v1/',
    })

    expect(receipt).toMatchObject({ campaignId: 'campaign-1', created: true })
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      'https://tap.example/api/v1/campaigns',
      expect.objectContaining({ method: 'POST' })
    )
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      'https://tap.example/api/v1/campaigns/campaign-1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ goal: '[NewsJack linkedin]\n\nThe terms changed today.' }),
      })
    )
  })

  it('updates a named campaign without creating another one', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ campaign: { id: 'campaign-existing', goal: 'stored' } }))

    const receipt = await exportJackToTap({
      apiKey: 'tap_ak_test',
      campaignId: 'campaign-existing',
      title: 'Ignored for existing campaign',
      jack: 'One owned Jack.',
      platform: 'newsletter',
      fetcher,
    })

    expect(receipt.created).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('PATCH')
  })

  it('surfaces TAP refusal detail instead of reporting success', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        jsonResponse({ error: 'Insufficient scope: campaigns:write required' }, 403)
      )

    await expect(
      exportJackToTap({
        apiKey: 'tap_ak_test',
        campaignId: 'campaign-1',
        title: 'Example',
        jack: 'Example Jack',
        platform: 'linkedin',
        fetcher,
      })
    ).rejects.toThrow('Insufficient scope')
  })
})
