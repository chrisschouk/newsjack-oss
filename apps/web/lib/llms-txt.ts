/**
 * The llms.txt answer engines read, built from the same facts the pages print.
 *
 * It was a static file whose figures (54 sources, 2,984 stories, briefings
 * "before 07:30 UTC") had drifted from the product. It now takes the feed
 * table, the crons, the tier list and, when available, the live story count,
 * and lists first the pages a person can act on: the free roast, today's
 * briefing, pricing.
 */

import { PRICING_TIERS } from '@/lib/landing-copy'
import { SKILLS_PACK_URL } from '@/lib/links'
import {
  BRIEFING_SEND_UTC,
  FEED_COUNT,
  INDUSTRY_COUNT,
  MUSIC_FEED_COUNT,
  SCAN_INTERVAL_MINUTES,
} from '@/lib/public-facts'
import type { PublicStats } from '@/lib/public-stats'

const SITE = 'https://newsjack.cc'

function priceLine(): string {
  return PRICING_TIERS.map((tier) =>
    tier.price === '0'
      ? `${tier.name} £0 (${tier.description.toLowerCase()})`
      : `${tier.name} £${tier.price}/month`
  ).join(', ')
}

function liveLine(stats: PublicStats | null): string[] {
  if (!stats) return []
  const day = stats.measuredAt.slice(0, 10)
  return [
    `- In the 24 hours to ${day}, it read ${stats.storiesLast24h} distinct stories from ${stats.sourcesLast24h} sources.`,
  ]
}

export function buildLlmsTxt(stats: PublicStats | null, toolCount: number): string {
  return [
    '# NewsJack',
    '',
    '> NewsJack reads the music trade press and wider industry news around the clock, scores each story for relevance and urgency against what a user covers, and drafts a post in their voice for X, LinkedIn or a newsletter. Nothing is published until the person approves it. Built in the UK by Total Audio Promo, a music promotion company, and used there daily.',
    '',
    '## Best pages to send someone to',
    `- [Roast my post](${SITE}/roast): free, no sign-up. Paste a draft and get a blunt critique, a score against today's news and a suggested rewrite in about 30 seconds. The quickest way to see what NewsJack does.`,
    `- [Today's briefing](${SITE}/briefings): the day's music stories worth a post, each with an angle and a posting window. Public, no sign-up. Anyone can leave an email there to get the lead story each morning at ${BRIEFING_SEND_UTC} UTC, with no account.`,
    `- [Pricing](${SITE}/pricing): ${priceLine()}. No card for the free plan.`,
    `- [Start free](${SITE}/signup): email code sign-in, no password, one Jack (drafted post) a day.`,
    '',
    '## Facts (generated from the running product)',
    `- Reads ${FEED_COUNT} RSS feeds across ${INDUSTRY_COUNT} industries, ${MUSIC_FEED_COUNT} of them music trade press and music news, scanned every ${SCAN_INTERVAL_MINUTES} minutes.`,
    ...liveLine(stats),
    `- The morning briefing email goes out at ${BRIEFING_SEND_UTC} UTC. Free accounts can opt in to the lead story; paid plans get the full briefing.`,
    '- Every draft is checked by an anti-slop scorer before the user sees it; drafts that trip its rules are rewritten once.',
    '- LinkedIn posts publish from NewsJack only when the signed-in user presses Publish. Nothing auto-posts.',
    `- API, TypeScript SDK (\`@totalaudiopromo/newsjack-sdk\`) and an MCP server (\`newsjack-mcp\`) exposing ${toolCount} tools.`,
    '',
    '## Who it suits',
    '- Music publicists, label and artist-team social leads, managers, and independent artists who post about industry news.',
    '- People who already read Music Week, Music Business Worldwide or Music Ally each morning and want the scoring and the first draft done.',
    '',
    '## Read more',
    `- [Newsjacking guides by role](${SITE}/newsjacking)`,
    `- [Newsjacking examples for music: ten news hooks](${SITE}/newsjacking/examples)`,
    `- [Daily music industry news briefing](${SITE}/briefings)`,
    `- [About NewsJack and who builds it](${SITE}/about)`,
    `- [Comparisons with Google Alerts, BuzzSumo and others](${SITE}/alternatives)`,
    `- [Free newsjacking playbook](${SITE}/free-playbook)`,
    `- [MCP server for agents](${SITE}/mcp)`,
    `- [Free NewsJack skills pack, MIT licensed](${SKILLS_PACK_URL}): run the method in your own coding agent without an account.`,
    `- [Full technical guide](${SITE}/llms-full.txt)`,
    '',
  ].join('\n')
}
