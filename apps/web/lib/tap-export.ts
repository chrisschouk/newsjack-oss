const DEFAULT_TAP_API_URL = 'https://totalaudiopromo.com/api/v1'

type Fetcher = typeof fetch

export interface TapExportInput {
  apiKey: string
  title: string
  jack: string
  platform: string
  campaignId?: string
  baseUrl?: string
  fetcher?: Fetcher
}

export interface TapExportReceipt {
  campaignId: string
  campaignUrl: string
  created: boolean
  acknowledgedAt: string
}

class TapExportError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'TapExportError'
  }
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new TapExportError(
      `TAP returned a non-JSON response (${response.status}).`,
      response.status
    )
  }

  if (!response.ok) {
    const detail =
      typeof body === 'object' && body && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `HTTP ${response.status}`
    throw new TapExportError(`TAP refused the export: ${detail}`, response.status)
  }

  if (typeof body !== 'object' || body === null) {
    throw new TapExportError('TAP returned an invalid acknowledgement.', response.status)
  }

  return body as Record<string, unknown>
}

async function requestTap(
  fetcher: Fetcher,
  url: string,
  apiKey: string,
  method: 'POST' | 'PATCH',
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const response = await fetcher(url, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  return readResponse(response)
}

function campaignIdFrom(body: Record<string, unknown>): string | null {
  const campaign = body.campaign
  if (typeof campaign !== 'object' || campaign === null || !('id' in campaign)) return null
  return typeof campaign.id === 'string' ? campaign.id : null
}

/**
 * Export one Jack into TAP and return only after TAP acknowledges the write.
 *
 * The TAP create endpoint does not accept a campaign goal, so a new export is
 * a create followed by an owner-scoped PATCH through TAP's public API.
 */
export async function exportJackToTap(input: TapExportInput): Promise<TapExportReceipt> {
  const apiKey = input.apiKey.trim()
  if (!apiKey) throw new TapExportError('TAP_API_KEY is not configured.')
  if (!input.jack.trim()) throw new TapExportError('A Jack is required for export.')

  const fetcher = input.fetcher ?? fetch
  const baseUrl = (input.baseUrl ?? DEFAULT_TAP_API_URL).replace(/\/$/, '')
  let campaignId = input.campaignId
  let created = false

  if (!campaignId) {
    const createdBody = await requestTap(fetcher, `${baseUrl}/campaigns`, apiKey, 'POST', {
      name: input.title,
      status: 'draft',
      services: ['social'],
    })
    campaignId = campaignIdFrom(createdBody) ?? undefined
    if (!campaignId) throw new TapExportError('TAP did not acknowledge the new campaign ID.')
    created = true
  }

  await requestTap(
    fetcher,
    `${baseUrl}/campaigns/${encodeURIComponent(campaignId)}`,
    apiKey,
    'PATCH',
    {
      goal: `[NewsJack ${input.platform}]\n\n${input.jack}`,
    }
  )

  return {
    campaignId,
    campaignUrl: `https://totalaudiopromo.com/campaigns/${encodeURIComponent(campaignId)}`,
    created,
    acknowledgedAt: new Date().toISOString(),
  }
}

export { TapExportError }
