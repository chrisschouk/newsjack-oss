import { Suspense } from 'react'
import type { Metadata } from 'next'
import { WelcomeFlow } from './WelcomeFlow'

/**
 * The first run.
 *
 * Deliberately a shell with no data fetching and no auth check of its own. All
 * state comes from `GET /api/onboarding` in the browser, which is what makes
 * the flow drivable in a test: Playwright can stub a browser request and cannot
 * see a server component's. Auth is enforced by that route, which returns 401,
 * and the client sends a 401 to sign-in.
 *
 * It sits outside the dashboard route group on purpose, so it gets the root
 * layout and none of DashboardShell's sidebar.
 */
export const metadata: Metadata = {
  title: 'Set up NewsJack',
  robots: { index: false, follow: false },
}

export default function WelcomePage() {
  // WelcomeFlow reads the step from useSearchParams, which forces a client
  // bailout during prerender. Without this boundary `next build` fails on
  // /welcome, and `next dev` does not — which is exactly how it got through a
  // passing e2e run and failed on Vercel.
  return (
    <Suspense fallback={null}>
      <WelcomeFlow />
    </Suspense>
  )
}
