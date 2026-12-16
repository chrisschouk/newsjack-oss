/**
 * The lead draft rewritten in each reader's saved voice at send time.
 *
 * What matters: an entitled reader with a real voice profile gets a draft for
 * their own lead story, everyone else keeps the shared house draft, and no
 * failure along the way stops an email from going.
 */

import { describe, it, expect, vi } from 'vitest'
import { withPersonalLeadDrafts, type PersonalLeadDeps } from '@/lib/briefings/personal-lead'
import { HOUSE_DRAFT_VOICE } from '@/lib/briefings/drafting'
import type { Briefing, BriefingStory } from '@/lib/briefings-data'
import type { BriefingRecipient } from '@/lib/briefing-delivery'
import type { VoiceProfile } from '@/lib/voice'

function story(id: string, topicSlug: string): BriefingStory {
  return {
    id,
    title: `Story ${id}`,
    summary: `Summary ${id}`,
    source: 'Source',
    sourceUrl: `https://example.com/${id}`,
    relevanceScore: 80,
    viralPotential: 70,
    urgency: 'high',
    topicSlug,
    topicLabel: topicSlug,
    angles: [],
    postingWindow: 'Today',
  }
}

const BRIEFING: Briefing = {
  date: '2026-12-13',
  headline: 'h',
  intro: 'i',
  stories: [story('a', 'streaming'), story('b', 'radio-podcast')],
}

const VOICE: VoiceProfile = {
  id: 'v1',
  name: 'Me',
  tone: 'Dry, direct, a little wry.',
  sample_posts: ['Radio still breaks records. Nobody tweets about it.'],
  avoid_words: ['synergy'],
  allow_em_dashes: false,
  allow_emojis: false,
  allow_hashtags: false,
  sign_off: null,
  default_heat: 2,
  default_humanise: 1,
  default_formality: 1,
  default_length: 'standard',
  default_include_source: true,
  generation: {},
}

function recipient(overrides: Partial<BriefingRecipient> = {}): BriefingRecipient {
  return {
    userId: 'u1',
    email: 'reader@example.com',
    industries: [],
    teaser: false,
    voiceEligible: true,
    ...overrides,
  }
}

function deps(overrides: Partial<PersonalLeadDeps> = {}): PersonalLeadDeps {
  return {
    loadVoice: vi.fn().mockResolvedValue(VOICE),
    fetchArticle: vi.fn().mockResolvedValue('Article body.'),
    draft: vi.fn().mockResolvedValue('Personal draft.'),
    ...overrides,
  }
}

describe('withPersonalLeadDrafts', () => {
  it('gives an entitled reader with a voice a draft written in that voice', async () => {
    const d = deps()
    const [out] = await withPersonalLeadDrafts(BRIEFING, [recipient()], d)
    expect(out.leadDraft).toBe('Personal draft.')
    const [leadStory, voice] = vi.mocked(d.draft).mock.calls[0]
    expect(leadStory).toMatchObject({ title: 'Story a', articleText: 'Article body.' })
    expect(voice).not.toBe(HOUSE_DRAFT_VOICE)
    expect(voice.system).toContain('Dry, direct, a little wry.')
    expect(voice.avoidWords).toEqual(['synergy'])
  })

  it("drafts the reader's own lead story after the industry filter", async () => {
    const d = deps()
    await withPersonalLeadDrafts(BRIEFING, [recipient({ industries: ['radio-podcast'] })], d)
    expect(vi.mocked(d.draft).mock.calls[0][0].title).toBe('Story b')
  })

  it('leaves readers without the entitlement, teaser readers and empty voices alone', async () => {
    const d = deps({
      loadVoice: vi
        .fn()
        .mockResolvedValue({ ...VOICE, tone: null, sample_posts: [], avoid_words: [] }),
    })
    const out = await withPersonalLeadDrafts(
      BRIEFING,
      [
        recipient({ userId: 'free', voiceEligible: false }),
        recipient({ userId: 'teaser', teaser: true }),
        recipient({ userId: 'empty' }),
      ],
      d
    )
    expect(out.every((r) => r.leadDraft === undefined)).toBe(true)
    expect(d.draft).not.toHaveBeenCalled()
    expect(d.loadVoice).toHaveBeenCalledTimes(1)
  })

  it('falls back to the shared draft when generation fails or comes back empty', async () => {
    const draft = vi
      .fn()
      .mockRejectedValueOnce(new Error('model down'))
      .mockResolvedValueOnce(undefined)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await withPersonalLeadDrafts(
      BRIEFING,
      [recipient({ userId: 'x' }), recipient({ userId: 'y' })],
      deps({ draft })
    )
    expect(out.map((r) => r.leadDraft)).toEqual([undefined, undefined])
    spy.mockRestore()
  })

  it('drafts without the article when the fetch fails', async () => {
    const d = deps({ fetchArticle: vi.fn().mockRejectedValue(new Error('403')) })
    const [out] = await withPersonalLeadDrafts(BRIEFING, [recipient()], d)
    expect(out.leadDraft).toBe('Personal draft.')
    expect(vi.mocked(d.draft).mock.calls[0][0].articleText).toBeUndefined()
  })

  it('fetches each article once however many readers lead with it', async () => {
    const d = deps()
    const readers = Array.from({ length: 7 }, (_, i) => recipient({ userId: `u${i}` }))
    const out = await withPersonalLeadDrafts(BRIEFING, readers, d)
    expect(d.fetchArticle).toHaveBeenCalledTimes(1)
    expect(out.map((r) => r.userId)).toEqual(readers.map((r) => r.userId))
  })
})
