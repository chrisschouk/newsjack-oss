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

describe('deliverBriefing', () => {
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

    await expect(deliverBriefing(briefing, recipient, 'from@example.com', send)).resolves.toEqual({
      kind: 'failed',
      userId: 'user-1',
      reason: 'socket closed',
    })
  })
})
