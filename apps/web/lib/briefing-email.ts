/**
 * Morning angles digest — HTML template + unsubscribe token helpers.
 *
 * Light theme with action labels (Post now / Post today / Watch / Skip)
 * replacing raw scores. Positive labels link to the story generator. Logo
 * and wordmark at the top, trending chart, and original subject set.
 *
 * Templates and pure-logic builders have been extracted to lib/email/ so
 * each concern can be tested and modified independently.
 */

import type { Briefing, BriefingStory } from './briefings-data'
import { buildSubject, escapeHtml } from './email/builders'
import {
  logoBlock,
  todaysJackBlock,
  trendingBlock,
  storyCard,
  upsellBlock,
  footerBlock,
  emailWrapper,
  eyebrow,
  FONT_STACK,
} from './email/templates'

export type { Briefing, BriefingStory }
export {
  unsubscribeToken,
  verifyUnsubscribeToken,
  unsubscribeUrl,
  actionLabel,
} from './email/builders'

export interface DigestOptions {
  industries?: string[]
  teaser?: boolean
  userId: string
  /** Overrides the account unsubscribe link, for recipients with no account. */
  unsubscribeHref?: string
  /**
   * A lead draft written for this reader in their saved voice, replacing the
   * shared house draft. See lib/briefings/personal-lead.ts.
   */
  leadDraft?: string
}

/**
 * The stories one reader sees, best first: those in their industries when any
 * match, otherwise all of them. The first is the reader's lead story, so the
 * personal lead draft must be written for exactly this one.
 */
export function digestStories(briefing: Briefing, industries: string[] = []): BriefingStory[] {
  if (industries.length === 0) return briefing.stories
  const filtered = briefing.stories.filter((s) => industries.includes(s.topicSlug))
  return filtered.length > 0 ? filtered : briefing.stories
}

export function buildDigestEmail(
  briefing: Briefing,
  { industries = [], teaser = false, userId, unsubscribeHref, leadDraft }: DigestOptions
): { subject: string; html: string } | null {
  const stories = digestStories(briefing, industries)
  if (stories.length === 0) return null

  const best = leadDraft ? { ...stories[0], readyToPost: leadDraft } : stories[0]
  const rest = teaser ? [] : stories.slice(1)
  const subject = buildSubject(briefing, teaser)

  const body = [
    logoBlock(),
    eyebrow('Morning briefing', 'muted', '4px'),
    `<p style="margin:0 0 20px 0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:#64748b;">${escapeHtml(briefing.headline)}</p>`,
    todaysJackBlock(best, { personal: Boolean(leadDraft) }),
    teaser ? '' : trendingBlock(stories),
    rest.map((s) => storyCard(s)).join(''),
    upsellBlock(userId, teaser),
    footerBlock(userId, briefing.date, unsubscribeHref),
  ]
    .filter(Boolean)
    .join('')

  return { subject, html: emailWrapper(body, briefing.headline) }
}
