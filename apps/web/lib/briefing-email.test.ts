import { describe, it, expect } from 'vitest'
import { buildDigestEmail, actionLabel } from './briefing-email'
import type { Briefing, BriefingStory } from './briefings-data'

// The exact refusal that shipped in the screenshot this guard exists to stop.
const SHIPPED_REFUSAL =
  "I can't write this post because the story appears to contain fabricated details. There's no public disclosure from OpenAI and Hugging Face about models breaking containment and cyberattacking anyone, and \"GPT-5.6 Sol\" doesn't exist.\n\nI only work from real news. Do you have a genuine story you'd like me to turn into a post?"

function story(overrides: Partial<BriefingStory> = {}): BriefingStory {
  return {
    id: 's1',
    title: 'BBC Sounds rolls out personalised playlists',
    summary: 'BBC announced personalised playlists for UK licence-fee holders.',
    source: 'Music Business Worldwide',
    sourceUrl: 'https://www.musicbusinessworldwide.com',
    relevanceScore: 88,
    viralPotential: 81,
    urgency: 'high',
    topicSlug: 'bbc-sounds',
    topicLabel: 'BBC Sounds',
    angles: [{ platform: 'twitter', text: 'The first 48 hours set the training signal.' }],
    postingWindow: 'Next 6 hours peak.',
    ...overrides,
  }
}

function briefing(stories: BriefingStory[]): Briefing {
  return {
    date: '2026-07-22',
    headline: 'Music industry news — stories worth posting about today',
    intro: 'intro',
    stories,
  }
}

describe('actionLabel', () => {
  it('returns Post now for critical urgency', () => {
    expect(actionLabel(story({ urgency: 'critical', relevanceScore: 90 }))).toBe('Post now')
  })

  it('returns Post now for score >= 85', () => {
    expect(actionLabel(story({ urgency: 'medium', relevanceScore: 85 }))).toBe('Post now')
  })

  it('returns Post today for high urgency', () => {
    expect(actionLabel(story({ urgency: 'high', relevanceScore: 72 }))).toBe('Post today')
  })

  it('returns Post today for score >= 70', () => {
    expect(actionLabel(story({ urgency: 'low', relevanceScore: 70 }))).toBe('Post today')
  })

  it('returns Watch for medium urgency', () => {
    expect(actionLabel(story({ urgency: 'medium', relevanceScore: 55 }))).toBe('Watch')
  })

  it('returns Skip for low urgency and score < 50', () => {
    expect(actionLabel(story({ urgency: 'low', relevanceScore: 40 }))).toBe('Skip')
  })
})

describe('buildDigestEmail — refusal never renders as a post', () => {
  it('drops a refusal stored in readyToPost (the shipped bug)', () => {
    const digest = buildDigestEmail(briefing([story({ readyToPost: SHIPPED_REFUSAL })]), {
      userId: 'u1',
    })
    expect(digest).not.toBeNull()
    const html = digest!.html
    // The refusal text must not appear anywhere in the email...
    expect(html).not.toContain("I can't")
    expect(html).not.toContain('GPT-5.6 Sol')
    expect(html).not.toContain('genuine story')
    // ...and the "Ready to post" block must be suppressed entirely.
    expect(html).not.toContain('Ready to post')
    // The CTA falls back to "Draft this post" rather than "Make it mine".
    expect(html).toContain('Draft this post')
    expect(html).not.toContain('Make it mine')
  })

  it('still renders a genuine, publishable readyToPost', () => {
    const good =
      'BBC Sounds shipped personalised playlists this morning. Pitch your UK release now.'
    const digest = buildDigestEmail(briefing([story({ readyToPost: good })]), { userId: 'u1' })
    const html = digest!.html
    expect(html).toContain('Ready to post')
    expect(html).toContain(good)
    expect(html).toContain('Make it mine')
  })

  it("shows the reader's own draft, labelled as theirs, in place of the house draft", () => {
    const house =
      'BBC Sounds shipped personalised playlists this morning. Pitch your UK release now.'
    const mine = 'Personalised playlists on BBC Sounds. Good week to pitch a UK release.'
    const html = buildDigestEmail(briefing([story({ readyToPost: house })]), {
      userId: 'u1',
      leadDraft: mine,
    })!.html
    expect(html).toContain(mine)
    expect(html).not.toContain(house)
    expect(html).toContain('Ready to post, in your voice')
  })

  it('still suppresses a personal draft that is a refusal', () => {
    const html = buildDigestEmail(briefing([story()]), {
      userId: 'u1',
      leadDraft: SHIPPED_REFUSAL,
    })!.html
    expect(html).not.toContain('Ready to post')
  })
})

describe('buildDigestEmail — "Draft this post" link', () => {
  it('points at the generator with the story attached, separators escaped', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    const href = digest!.html.match(/<a href="([^"]*generate[^"]*)"/)![1]

    expect(href).toContain('https://newsjack.cc/dashboard/content/generate?')
    // Bare & in an href is invalid HTML and email sanitisers are unforgiving.
    expect(href).not.toMatch(/&(?!amp;)/)

    // Decoding the entity back gives a URL carrying every field the generator
    // needs to prefill without a story row.
    const url = new URL(href.replace(/&amp;/g, '&'))
    expect(url.searchParams.get('title')).toBe('BBC Sounds rolls out personalised playlists')
    expect(url.searchParams.get('url')).toBe('https://www.musicbusinessworldwide.com')
    expect(url.searchParams.get('src')).toBe('Music Business Worldwide')
    expect(url.searchParams.get('summary')).toBeTruthy()
  })
})

describe('buildDigestEmail — trending chart', () => {
  it('renders a trending block when there are 3+ topics', () => {
    const digest = buildDigestEmail(
      briefing([
        story({ id: 'a', topicSlug: 'bbc-sounds', topicLabel: 'BBC Sounds', relevanceScore: 88 }),
        story({ id: 'b', topicSlug: 'spotify', topicLabel: 'Spotify', relevanceScore: 72 }),
        story({ id: 'c', topicSlug: 'bandcamp', topicLabel: 'Bandcamp', relevanceScore: 65 }),
      ]),
      { userId: 'u1' }
    )
    expect(digest!.html).toContain("What's trending today")
    expect(digest!.html).toContain('Spotify')
  })

  it('omits the trending block from the free teaser', () => {
    const digest = buildDigestEmail(
      briefing([
        story({ id: 'a', topicLabel: 'BBC Sounds' }),
        story({ id: 'b', topicLabel: 'Spotify' }),
      ]),
      { userId: 'u1', teaser: true }
    )
    expect(digest!.html).not.toContain("What's trending today")
  })
})

describe('buildDigestEmail — upsells', () => {
  it('renders upgrade CTA in the teaser', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1', teaser: true })
    expect(digest!.html).toContain('Want the full briefing?')
    expect(digest!.html).toContain('See plans')
  })

  it('renders Pro upsell for paid users', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1', teaser: false })
    expect(digest!.html).toContain('Running a busy roster?')
    expect(digest!.html).toContain('Upgrade')
  })
})

describe('buildDigestEmail — branding', () => {
  it('renders the NewsJack wordmark (no SVG icon)', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.html).toContain('News<span style="color:')
    expect(digest!.html).toContain('Jack</span>')
    expect(digest!.html).not.toContain('<svg')
  })

  it('does not include TAP footer branding', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.html).not.toContain('Total Audio Promo')
    expect(digest!.html).not.toContain('totalaudiopromo.com')
  })

  it('renders action badges instead of raw scores', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    // Should not contain the old "score 88" pattern
    expect(digest!.html).not.toContain('score 88')
    // Should contain the action label
    expect(digest!.html).toContain('Post now')
  })

  it('does not render referral prompt (404 link removed)', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.html).not.toContain('Share NewsJack')
    expect(digest!.html).not.toContain('get a month free')
  })
})

describe('buildDigestEmail — subject lines', () => {
  it('uses the rotating subject set for paid users', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.subject).toBeTruthy()
    // 22 Jul → day=22 → fullSubjects[22 % 4] = fullSubjects[2] = "...and N-1 more to post about"
    expect(digest!.subject).toContain('more to post about')
  })

  it('returns teaser subject for free users', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1', teaser: true })
    expect(digest!.subject).toContain("Today's jack")
  })
})

describe('buildDigestEmail — light theme', () => {
  it('uses light background', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.html).toContain('background:#f8fafc')
  })

  it('uses dark text on light background', () => {
    const digest = buildDigestEmail(briefing([story()]), { userId: 'u1' })
    expect(digest!.html).toContain('color:#0f172a')
  })
})
