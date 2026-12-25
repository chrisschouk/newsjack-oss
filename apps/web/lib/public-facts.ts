/**
 * The numbers a public page is allowed to print, derived from the code that
 * makes them true (GTM decision 4: every number must be checkable against the
 * running product).
 *
 * Hand-typed counts drifted: the comparison hub said "150+ music-specific
 * sources" and the briefings page "200+ music industry stories" while the feed
 * table held 42 feeds. Import from here instead of typing a figure into copy.
 * `public-facts.test.ts` holds the cron cadence to `vercel.json`.
 */

import { SOURCES } from '@/lib/engine/sources'
import { INDUSTRY_SLUGS } from '@/lib/domain/industries'

/** Every RSS/Atom feed the scanner reads. Some serve several industries, so count distinct URLs. */
export const FEED_COUNT = new Set(
  Object.values(SOURCES).flatMap((feeds) => feeds.map((feed) => feed.url))
).size

/** Feeds in the music table alone, the niche the content is written for. */
export const MUSIC_FEED_COUNT = SOURCES.music.length

/** Industries a user can choose to have monitored. */
export const INDUSTRY_COUNT = INDUSTRY_SLUGS.length

/** `/api/engine/scan` runs on `*\/5 * * * *`. */
export const SCAN_INTERVAL_MINUTES = 5

/** `/api/cron/briefings/send` runs at 07:20 UTC (07:20 in winter, 08:20 in British Summer Time). */
export const BRIEFING_SEND_UTC = '07:20'

export const PRICES_GBP = { free: 0, creator: 9, pro: 29, agency: 79 } as const
