import { FEED_COUNT, MUSIC_FEED_COUNT, SCAN_INTERVAL_MINUTES } from './public-facts'

/**
 * The pricing tiers and FAQ answers the homepage prints.
 *
 * They lived inline in `HomeClient.tsx`. They moved here when the in-page
 * WebMCP `get_newsjack_offer` tool needed the same facts, because a second copy
 * of a price list is the drift this repo keeps paying for: a tool telling an
 * agent one price while the page shows another is worse than no tool at all.
 *
 * Keep the tiers in step with the `tier_limits` table (supabase/migrations).
 */

export interface PricingTier {
  name: string
  /** Whole pounds per month, as printed. */
  price: string
  description: string
  features: string[]
  cta: string
  popular: boolean
}

export const PRICING_TIERS: PricingTier[] = [
  {
    name: 'Free',
    price: '0',
    description: 'One Jack a day, no card, no end date',
    features: [
      '1 Jack a day',
      '1 industry monitored',
      '3 roasts a day',
      'House voice',
      'Anti-slop scoring on every draft',
      'Publish straight to LinkedIn',
      'Web dashboard and Chrome extension',
    ],
    cta: 'Start free',
    popular: false,
  },
  {
    name: 'Creator',
    price: '9',
    description: 'For artists and creators posting most days',
    features: [
      '20 Jacks a day',
      '3 industries monitored',
      '20 roasts a day',
      'Your own voice profile',
      'Morning angles email',
      'X, LinkedIn and newsletter formats',
    ],
    cta: 'Choose Creator',
    popular: false,
  },
  {
    name: 'Pro',
    price: '29',
    description: 'For publicists and content teams',
    features: [
      'Unlimited Jacks and roasts',
      '10 industries monitored',
      'Your own voice profile',
      'Morning angles email',
      'API access',
    ],
    cta: 'Choose Pro',
    popular: true,
  },
  {
    name: 'Agency',
    price: '79',
    description: 'For agencies running several rosters',
    features: [
      'Everything in Pro',
      'Unlimited industries',
      'Direct email support from the people who build it',
    ],
    cta: 'Choose Agency',
    popular: false,
  },
]

export interface Faq {
  question: string
  answer: string
}

export const FAQS: Faq[] = [
  {
    question: 'What is newsjacking?',
    answer:
      'Newsjacking is posting a useful take on a news story while people are still reading about it. For a publicist or a label that usually means the trade press: a playlist policy change, a royalty ruling, a festival line-up. The take has to be yours and it has to be early.',
  },
  {
    question: 'How does NewsJack find relevant stories?',
    answer: `The scanner reads ${FEED_COUNT} RSS feeds every ${SCAN_INTERVAL_MINUTES} minutes, ${MUSIC_FEED_COUNT} of them music trade press and music news, plus community sources such as Reddit four times a day. Each story is scored against the industries and keywords you chose and marked for urgency, so the morning list is short.`,
  },
  {
    question: 'Which platforms can I create a Jack for?',
    answer:
      'X posts and threads, LinkedIn posts and newsletter snippets. LinkedIn can publish from NewsJack once you connect it; the others are yours to copy.',
  },
  {
    question: 'Can I customise the content voice?',
    answer:
      'Creator, Pro, and Agency plans include custom voice profiles. Set your preferred tone, phrases, and style to match your brand.',
  },
  {
    question: 'How is this different from open-source agent skills?',
    answer:
      'Agent-skill toolkits need a terminal, a coding agent on your machine and your own API keys, and they only watch the news while your laptop is open. NewsJack is hosted, so the scan runs overnight and the drafts are waiting in the morning. If you prefer the toolkit route, our own skills pack is free on GitHub.',
  },
  {
    question: 'How is this different from DIY automation workflows?',
    answer:
      'You can wire this up yourself with an automation tool, a news API key, AI billing and a spreadsheet of your old posts. It takes an evening and breaks quietly. NewsJack is that pipeline as a product, tuned for music and the trade press, with the scoring maintained for you.',
  },
  {
    question: 'What does it cost to try?',
    answer:
      'Nothing. The free plan gives you one Jack a day on one industry, with no card and no end date. Paid plans add more Jacks, more industries, your own voice profile and the morning email, and you can cancel from the billing page whenever you like.',
  },
  {
    question: 'How do you stop the drafts reading like AI wrote them?',
    answer:
      'Two ways. The prompt bans the constructions that give it away, and then a scorer we wrote checks whether the model actually listened: banned words, the "it is not X, it is Y" move, tricolons, engagement-bait closers, sentences that all come out the same length. A draft that trips a rule goes back for one rewrite with its own violations attached, and you get whichever version scores cleaner. The scorer runs on every generation, not on a sample.',
  },
]
