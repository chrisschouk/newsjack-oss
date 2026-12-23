import { describe, expect, it, vi } from 'vitest'
import { deliverBriefing, type BriefingRecipient } from './briefing-delivery'
import type { Briefing } from './briefing-email'

const story = {
  id: 'story-1',
  title: 'A useful story',
  summary: 'Summary',
  source: 'Source',
  sourceUrl: 'https://example.com/story',
  relevanceScore: 90,
  viralPotential: 80,
  urgency: 'high' as const,
  topicSlug: 'music',
  topicLabel: 'Music',
  angles: [],
  postingWindow: 'Today',
}

const briefing: Briefing = {
  date: '2026-09-04',
  headline: 'Today',
  intro: 'Briefing',
  stories: [story],
}

const recipient: BriefingRecipient = {
  userId: 'user-1',
  email: 'reader@example.com',
  teaser: false,
  industries: [],
}

const noWait = async () => {}
const deliver = (send: Parameters<typeof deliverBriefing>[3]) =>
  deliverBriefing(briefing, recipient, 'from@example.com', send, noWait)

describe('deliverBriefing', () => {
  it('retries a rate limit with the same key, so a retry can never send twice', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ error: { name: 'rate_limit_exceeded', message: 'slow down' } })
      .mockRejectedValueOnce(new Error('socket closed'))
      .mockResolvedValue({ data: { id: 'email-1' } })

    expect(await deliver(send)).toMatchObject({ kind: 'sent', providerId: 'email-1' })
    expect(send.mock.calls.map((call) => call[1])).toEqual(
      Array(3).fill('briefing/2026-09-04/user-1')
    )
  })

  it('does not retry an error that will not clear', async () => {
    const send = vi.fn().mockResolvedValue({ error: { name: 'validation_error', message: 'bad' } })
    expect(await deliver(send)).toMatchObject({ kind: 'failed', reason: 'bad' })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('treats a second run of the cron as already sent, not as a failure', async () => {
    const send = vi.fn().mockResolvedValue({ error: { name: 'invalid_idempotent_request' } })
    expect(await deliver(send)).toEqual({
      kind: 'skipped',
      userId: 'user-1',
      reason: 'already_sent',
    })
  })

  it('returns the provider identifier only for an acknowledged send', async () => {
    const send = vi.fn().mockResolvedValue({ data: { id: 'email-1' }, error: null })

    await expect(deliverBriefing(briefing, recipient, 'from@example.com', send)).resolves.toEqual({
      kind: 'sent',
      userId: 'user-1',
      providerId: 'email-1',
    })
  })

  it('distinguishes a digest with no Stories from a send', async () => {
    const send = vi.fn()

    await expect(
      deliverBriefing({ ...briefing, stories: [] }, recipient, 'from@example.com', send)
    ).resolves.toEqual({ kind: 'skipped', userId: 'user-1', reason: 'no_matching_stories' })
    expect(send).not.toHaveBeenCalled()
  })

  it('reports provider-level errors returned in a fulfilled promise', async () => {
    const send = vi.fn().mockResolvedValue({ data: null, error: { message: 'domain rejected' } })

    await expect(deliverBriefing(briefing, recipient, 'from@example.com', send)).resolves.toEqual({
      kind: 'failed',
      userId: 'user-1',
      reason: 'domain rejected',
    })
  })

  it('reports thrown transport errors', async () => {
    const send = vi.fn().mockRejectedValue(new Error('socket closed'))

    await expect(
      deliverBriefing(briefing, recipient, 'from@example.com', send, noWait)
    ).resolves.toEqual({
      kind: 'failed',
      userId: 'user-1',
      reason: 'socket closed',
    })
  })
})
