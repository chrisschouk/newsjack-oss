import type { Metadata } from 'next'
import PricingClient from './PricingClient'
import { MONTHLY_GBP, annualOnSale } from '@/lib/billing/plans'
import { pageMetadata } from '@/lib/seo'
import { NEWSJACK_PRICES } from '@/lib/stripe'
import { FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'NewsJack pricing: a free newsjacking plan, paid plans from £9',
  absoluteTitle: true,
  description: `NewsJack pricing in GBP. Free: one Jack a day, no card, no end date. Creator £${MONTHLY_GBP.creator}, Pro £${MONTHLY_GBP.pro} and Agency £${MONTHLY_GBP.agency} a month${
    annualOnSale(NEWSJACK_PRICES) ? ', with annual Creator and Pro plans at two months free' : ''
  }.`,
  path: '/pricing',
})

export default function PricingPage() {
  // Plan offers live once, on the root layout's SoftwareApplication
  // (lib/seo.ts), priced from the checkout table. A second copy here used to
  // disagree with it and left out the annual plans.
  return (
    <>
      <PricingClient
        annualAvailable={annualOnSale(NEWSJACK_PRICES)}
        facts={{ feedCount: FEED_COUNT, scanMinutes: SCAN_INTERVAL_MINUTES }}
      />
    </>
  )
}
