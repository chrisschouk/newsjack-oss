import { PRICING_TIERS } from '@/lib/landing-copy'
import type { ModelContextTool } from '../model-context'

const SITE = 'https://newsjack.cc'

/** When the morning briefing is on the page and in inboxes, as the homepage promises. */
export const BRIEFING_READY_BY = '07:30'

/**
 * The offer, in one read: plans and prices, what a Jack is, when the briefing
 * lands, and how publishing waits for a person. Pure, so the test can hold it
 * to the same numbers the homepage prints.
 */
export function newsjackOffer() {
  return {
    name: 'NewsJack',
    oneLine: 'Post about the news while it is still news.',
    what: 'NewsJack reads the music, tech and marketing trade press overnight, scores every story for relevance and viral potential, and leaves a draft in your voice by 07:30. You approve it and it goes to your LinkedIn.',
    jack: {
      definition:
        'A Jack is the post NewsJack drafts from one news Story, on the platform and in the format you choose, scored for the tells of AI writing before you see it.',
      lifecycle:
        'Story (found and scored) → Jack (drafted for you) → Post (kept, edited, scheduled, published with your approval).',
      platforms: ['twitter', 'linkedin', 'newsletter'],
    },
    briefing: {
      readyBy: `${BRIEFING_READY_BY} UK time, every weekday morning`,
      what: 'The top-scored music industry stories of the day, each with a Twitter angle, a LinkedIn angle and the posting window before the story goes stale.',
      url: `${SITE}/briefings`,
    },
    plans: {
      currency: 'GBP',
      billing: 'per month',
      tiers: PRICING_TIERS.map((tier) => ({
        name: tier.name,
        pricePerMonth: Number(tier.price),
        summary: tier.description,
        includes: tier.features,
        mostPopular: tier.popular,
      })),
      free: 'Free is £0 for one Jack a day on one industry. No card, no end date.',
      url: `${SITE}/pricing`,
    },
    publishing:
      'Nothing publishes on a schedule and nothing is sent on the user’s behalf. A scheduled Post waits as "ready" until a signed-in person presses Publish.',
    links: {
      home: SITE,
      pricing: `${SITE}/pricing`,
      briefings: `${SITE}/briefings`,
      startFree: `${SITE}/signup`,
    },
    builtBy: { name: 'Total Audio Promo', url: 'https://totalaudiopromo.com' },
  }
}

export function getNewsjackOfferTool(): ModelContextTool {
  return {
    name: 'get_newsjack_offer',
    title: 'What NewsJack offers',
    description:
      'The NewsJack offer: plans and prices in GBP (Free £0 for one Jack a day; Creator £9, Pro £29, Agency £79 per month), what a Jack is, when the 07:30 daily briefing lands, and how publishing waits for the user’s approval. Takes no arguments.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, untrustedContentHint: false, consequentialHint: false },
    execute: async () => newsjackOffer(),
  }
}
