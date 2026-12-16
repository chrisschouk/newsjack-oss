import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'

describe('truthful SDK surface', () => {
  it('reports unsupported briefing and engine methods without calling phantom routes', async () => {
    const fetcher = vi.fn()
    const client = new NewsjackClient({ fetch: fetcher })

    await expect(client.briefings.getToday()).rejects.toMatchObject({
      code: 'UNSUPPORTED_OPERATION',
    })
    await expect(client.engine.scan()).rejects.toMatchObject({ code: 'UNSUPPORTED_OPERATION' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refuses an external live probe because that path is cron-only', async () => {
    const fetcher = vi.fn()
    const client = new NewsjackClient({ fetch: fetcher })

    await expect(client.health.ai(true)).rejects.toMatchObject({ code: 'CRON_ONLY_OPERATION' })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
