/**
 * Roast follow-up email — sent once, the morning after a signed-in user's
 * first roast. Three stories from today's briefing with their angles, framed
 * around the roast they ran, closing on the Creator upgrade.
 *
 * Recipient selection lives in selectRoastFollowupRecipients so the cron
 * route stays a thin wrapper and the rules are testable without Supabase.
 */

import type { Briefing } from '../briefings-data'
import { escapeHtml, unsubscribeUrl } from './builders'
import {
  logoBlock,
  storyCard,
  footerBlock,
  emailWrapper,
  eyebrow,
  ctaPanel,
  FONT_STACK,
  PRICING_URL,
} from './templates'

const TEXT_DARK = '#0f172a'
const TEXT_MUTED = '#64748b'

export interface RoastFollowupCandidate {
  userId: string
  email: string
  tier: string
  /** email_subscriptions.status for this user, if a row exists */
  digestStatus?: string
  /** true when the user's earliest roast falls inside the target window */
  firstRoastInWindow: boolean
}

/**
 * A candidate receives the follow-up when all of these hold:
 * - their first-ever roast happened in the window (one email per user, ever)
 * - they have not unsubscribed from email
 * - they are not already receiving the morning digest (alert-tier users get
 *   it automatically; free users with status 'subscribed' opted into the
 *   teaser), because a second copy of the same angles reads as spam
 */
export function selectRoastFollowupRecipients(
  candidates: RoastFollowupCandidate[],
  alertTiers: Set<string>
): RoastFollowupCandidate[] {
  return candidates.filter((c) => {
    if (!c.firstRoastInWindow) return false
    if (c.digestStatus === 'unsubscribed') return false
    if (alertTiers.has(c.tier)) return false
    if (c.digestStatus === 'subscribed') return false
    return true
  })
}

export function buildRoastFollowupEmail(
  briefing: Briefing,
  userId: string
): { subject: string; html: string } | null {
  const stories = briefing.stories.slice(0, 3)
  if (stories.length === 0) return null

  const subject = 'Three angles worth posting this morning'

  const lede =
    "You ran a post through Roast yesterday. The same live feed that scored it produced this morning's briefing. These three stories carry the most standing right now."

  const intro = `
    ${eyebrow('After your roast', 'muted', '4px')}
    <h2 style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:20px;font-weight:700;color:${TEXT_DARK};line-height:1.3;">${escapeHtml(briefing.headline)}</h2>
    <p style="margin:0 0 20px 0;font-family:${FONT_STACK};font-size:13px;color:${TEXT_MUTED};line-height:1.6;">${lede}</p>`

  const upgrade = ctaPanel(
    'Want this every morning?',
    'Creator puts the full briefing in your inbox daily, tuned to your industries, from £9/mo.',
    PRICING_URL,
    'See plans'
  )

  const body = [
    logoBlock(),
    intro,
    stories.map((s) => storyCard(s)).join(''),
    upgrade,
    footerBlock(userId, briefing.date),
  ].join('')

  return { subject, html: emailWrapper(body, briefing.headline) }
}

export { unsubscribeUrl }
