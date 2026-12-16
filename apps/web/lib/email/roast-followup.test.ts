import { describe, it, expect } from 'vitest'
import {
  buildRoastFollowupEmail,
  selectRoastFollowupRecipients,
  type RoastFollowupCandidate,
} from './roast-followup'
import { scoreSlop } from '../slop-score'
import type { Briefing, BriefingStory } from '../briefings-data'

function story(overrides: Partial<BriefingStory> = {}): BriefingStory {
  return {
    title: 'Label drops the album a week early',
    source: 'Music Week',
    sourceUrl: 'https://example.com/story',
    summary: 'The label moved the date forward after a leak.',
    relevanceScore: 90,
    urgency: 'critical',
    topicSlug: 'music-industry',
    topicLabel: 'Music industry',
    postingWindow: 'Next 2 hours',
    angles: [{ platform: 'twitter', text: 'Early releases reward the fans who show up first.' }],
    ...overrides,
  } as BriefingStory
}

function briefing(storyCount: number): Briefing {
  return {
    date: '2026-08-30',
    headline: 'Four stories moving this morning',
    stories: Array.from({ length: storyCount }, (_, i) =>
      story({ title: `Story ${i + 1}`, sourceUrl: `https://example.com/${i + 1}` })
    ),
  } as Briefing
}

function candidate(overrides: Partial<RoastFollowupCandidate> = {}): RoastFollowupCandidate {
  return {
    userId: 'user-1',
    email: 'user@example.com',
    tier: 'free',
    firstRoastInWindow: true,
    ...overrides,
  }
}

describe('selectRoastFollowupRecipients', () => {
  const alertTiers = new Set(['creator', 'pro', 'agency'])

  it('keeps a free-tier first-time roaster with no digest preference', () => {
    expect(selectRoastFollowupRecipients([candidate()], alertTiers)).toHaveLength(1)
  })

  it('drops users whose first roast was before the window', () => {
    const out = selectRoastFollowupRecipients(
      [candidate({ firstRoastInWindow: false })],
      alertTiers
    )
    expect(out).toHaveLength(0)
  })

  it('drops unsubscribed users', () => {
    const out = selectRoastFollowupRecipients(
      [candidate({ digestStatus: 'unsubscribed' })],
      alertTiers
    )
    expect(out).toHaveLength(0)
  })

  it('drops users already receiving the digest, by tier or by opt-in', () => {
    const out = selectRoastFollowupRecipients(
      [
        candidate({ tier: 'creator' }),
        candidate({ userId: 'user-2', digestStatus: 'subscribed' }),
      ],
      alertTiers
    )
    expect(out).toHaveLength(0)
  })
})

describe('buildRoastFollowupEmail', () => {
  it('returns null when the briefing has no stories', () => {
    expect(buildRoastFollowupEmail(briefing(0), 'user-1')).toBeNull()
  })

  it('caps the email at three stories', () => {
    const message = buildRoastFollowupEmail(briefing(5), 'user-1')!
    expect(message.html).toContain('Story 1')
    expect(message.html).toContain('Story 3')
    expect(message.html).not.toContain('Story 4')
  })

  it('includes the pricing upgrade link and an unsubscribe link', () => {
    const message = buildRoastFollowupEmail(briefing(3), 'user-1')!
    expect(message.html).toContain('https://newsjack.cc/pricing')
    expect(message.html).toContain('/api/email/unsubscribe')
  })

  it('static copy passes the slop scorer', () => {
    const staticCopy = [
      'Three angles worth posting this morning',
      "You ran a post through Roast yesterday. The same live feed that scored it produced this morning's briefing. These three stories carry the most standing right now.",
      'Want this every morning?',
      'Creator puts the full briefing in your inbox daily, tuned to your industries, from £9/mo.',
    ].join('\n')
    expect(scoreSlop(staticCopy).score).toBe(0)
  })
})
