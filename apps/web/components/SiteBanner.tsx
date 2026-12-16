'use client'

import { usePathname } from 'next/navigation'
import { TapBanner } from '@totalaudiopromo/ui'

/**
 * The Total Audio Promo family banner, shown on the public site only.
 *
 * It sits in the document flow at `z-index: 51` (packages/ui/tokens.css), while
 * the dashboard's mobile header is `fixed top-0 z-40` (DashboardShell.tsx). The
 * banner therefore rendered on top of the header and hid the NewsJack logo and
 * the burger menu until the page was scrolled far enough to move it out of the
 * way — the menu was unreachable at the top of every dashboard screen on a
 * phone.
 *
 * Hidden by route rather than by auth state: the dashboard is the whole
 * signed-in surface, and a route check needs no session lookup, so there is no
 * flash of a banner that then disappears. A signed-in user browsing the
 * marketing pages still sees it, which is where it belongs.
 *
 * Kept here rather than in packages/ui because that package is a published API
 * shared with podflow, and this rule is specific to NewsJack's dashboard chrome.
 */
export function SiteBanner() {
  const pathname = usePathname()
  // /welcome is the first run and /upgrade confirms a payment. Both are product,
  // not marketing, so the family banner would push what the page is for below
  // the fold on a phone.
  const product = ['/dashboard', '/welcome', '/upgrade']
  if (product.some((prefix) => pathname?.startsWith(prefix))) return null
  return <TapBanner />
}
