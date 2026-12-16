import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { getPublicStats } from '@/lib/public-stats'
import { listAllBriefings } from '@/lib/briefings-server'
import { annualOnSale } from '@/lib/billing/plans'
import { NEWSJACK_PRICES } from '@/lib/stripe'
import { FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { pageMetadata } from '@/lib/seo'

// Hourly: the live story count and the latest briefing change through the day.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'NewsJack: the newsjacking tool for music industry news',
  absoluteTitle: true,
  socialTitle: "NewsJack: post about the news while it's still news",
  description: `NewsJack is a newsjacking tool for music PR. It reads the trade press every ${SCAN_INTERVAL_MINUTES} minutes, scores what is worth your take and drafts the post in your voice. Free plan.`,
  path: '',
})

export default async function Page() {
  const [stats, briefings] = await Promise.all([getPublicStats(), listAllBriefings()])
  return (
    <HomeClient
      stats={stats}
      latestBriefing={briefings[0] ?? null}
      annualAvailable={annualOnSale(NEWSJACK_PRICES)}
      facts={{ feedCount: FEED_COUNT, scanMinutes: SCAN_INTERVAL_MINUTES }}
    />
  )
}
