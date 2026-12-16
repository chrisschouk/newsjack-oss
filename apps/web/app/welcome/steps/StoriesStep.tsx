'use client'

/**
 * Step 3. Fill the feed before handing over.
 *
 * The step that did not exist and matters most. Stories are stored per user, so
 * a brand-new account has none until the next cron pass. Without this, signing
 * up and picking an industry lands you on a dashboard with nothing on it for up
 * to five minutes, which reads as a product that does not work.
 *
 * It does not tick sources off one by one. The scan is a single call that
 * returns a count when it has finished, so there is no per-source progress to
 * report and inventing one would be a lie about what the page knows. The real
 * feed names are listed, with one honest working state across them.
 *
 * **It does not wait for that call to come back, either.** Driving this on
 * production found the scan writing fourteen stories and then being killed
 * before it could respond: the POST logged status 0, the rows were there, and
 * the page span for ever. A first run cannot depend on a long request
 * returning. So the scan is started and then the state is polled, and the step
 * moves on the moment stories exist, however the request ended.
 */

import { useEffect, useRef, useState } from 'react'
import { Loader2, Rss } from 'lucide-react'
import { Button, EmptyState } from '@totalaudiopromo/ui/app'
import { SOURCES } from '@/lib/engine/sources'
import { isIndustrySlug } from '@/lib/domain/industries'
import type { OnboardingState } from '../WelcomeFlow'
import type { OnboardingStep } from '@/lib/domain/onboarding'

type Phase = 'scanning' | 'done' | 'empty'

/** How often to ask whether stories have landed. */
const POLL_MS = 4000
/** How long to keep asking before offering the empty state. */
const GIVE_UP_MS = 90_000

/**
 * Start a scan, then watch for its results rather than its response.
 *
 * The fetch is deliberately not awaited for the decision. Its response is a
 * nice-to-have; the rows are the fact.
 */
function useFirstScan(reload: () => Promise<void>): Phase {
  const [phase, setPhase] = useState<Phase>('scanning')
  const scanStarted = useRef(false)

  useEffect(() => {
    let cancelled = false
    const deadline = Date.now() + GIVE_UP_MS

    // Only the scan is guarded against a second run, not the polling.
    //
    // Strict mode mounts effects twice in development, and the obvious guard —
    // returning early on the second run — is wrong: the first run's cleanup has
    // already set its own `cancelled`, and it owned the only timer, so the
    // surviving effect does nothing and the step waits for ever. The e2e caught
    // exactly that. Polling is cheap and side-effect free, so each run arms its
    // own chain; the scan, which is neither, happens once.
    if (!scanStarted.current) {
      scanStarted.current = true
      // A 429 here is the manual-scan cooldown, which means a scan ran moments
      // ago; the poll below reads whatever it wrote. Any other failure is
      // equally survivable, because the cron scans every five minutes anyway.
      void fetch('/api/engine/scan', { method: 'POST' }).catch(() => undefined)
    }

    const tick = async () => {
      if (cancelled) return

      const res = await fetch('/api/onboarding').catch(() => null)
      const body = res?.ok ? await res.json().catch(() => null) : null
      if (cancelled) return

      if (body?.signals?.hasStories) {
        await reload()
        setPhase('done')
        return
      }

      if (Date.now() > deadline) {
        setPhase('empty')
        return
      }

      setTimeout(tick, POLL_MS)
    }

    const timer = setTimeout(tick, POLL_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [reload])

  return phase
}

export function StoriesStep({
  state,
  go,
  reload,
}: {
  state: OnboardingState
  go: (step: OnboardingStep) => void
  reload: () => Promise<void>
}) {
  const slug = state.industries[0]
  const sources = slug && isIndustrySlug(slug) ? SOURCES[slug] : []
  const phase = useFirstScan(reload)

  if (phase === 'scanning') {
    return (
      <div>
        <h1 className="mb-2 text-2xl font-bold text-slate-100 sm:text-3xl">
          Reading the last 48 hours
        </h1>
        <p className="mb-6 text-slate-300">
          {sources.length} {slug?.replace('-', ' and ')} sources, scored against your focus.
        </p>

        <ul className="mb-6 divide-y divide-white/5 rounded-xl border border-white/10 bg-white/[0.03]">
          {sources.slice(0, 8).map((source) => (
            <li key={source.name} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Rss className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-slate-300">{source.name}</span>
            </li>
          ))}
        </ul>

        <p className="flex items-center gap-2 text-sm text-slate-400" aria-busy="true">
          <Loader2 className="h-4 w-4 animate-spin" />
          Usually under a minute. After this it runs on its own every five minutes.
        </p>
      </div>
    )
  }

  if (phase === 'empty') {
    return (
      <EmptyState
        icon={Rss}
        title="Nothing has landed yet"
        description="Quiet news day, or your focus is narrow. The scan keeps running every five minutes and your dashboard fills as stories arrive."
        action={
          <a
            href="/dashboard"
            className="btn-gradient inline-flex rounded-lg px-5 py-2.5 text-sm font-medium"
          >
            Go to my dashboard
          </a>
        }
      />
    )
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold text-slate-100 sm:text-3xl">Your feed is ready.</h1>
      <p className="mb-6 text-slate-300">
        Scored against your focus. Now write something about the best one.
      </p>
      <Button onClick={() => go('first-jack')}>Pick a story</Button>
    </div>
  )
}
