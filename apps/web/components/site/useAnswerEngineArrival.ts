'use client'

import { useEffect, useState } from 'react'
import {
  detectAnswerEngine,
  isInternalReferrer,
  type AnswerEngineArrival,
} from '@/lib/answer-engine'
import { track } from '@/lib/analytics'

/** Several components on one page read the arrival; only the first reports it. */
let reported = false

/**
 * The answer engine this visitor came from, or null. Reports the arrival once,
 * on the page they landed on: to PostHog when consent allows, and always to the
 * cookie-free server counter. Later pages reached through our own `src=` links
 * still know the engine but do not count it again.
 */
export function useAnswerEngineArrival(): AnswerEngineArrival | null {
  const [arrival, setArrival] = useState<AnswerEngineArrival | null>(null)

  useEffect(() => {
    const referrer = document.referrer
    const found = detectAnswerEngine({ referrer, search: window.location.search })
    if (!found) return
    setArrival(found)
    if (reported || isInternalReferrer(referrer, window.location.origin)) return
    reported = true

    const landingPath = window.location.pathname
    track('answer_engine_arrival', {
      engine: found.engine,
      via: found.via,
      landing_path: landingPath,
    })
    const body = JSON.stringify({ engine: found.engine, via: found.via, landingPath })
    try {
      navigator.sendBeacon?.(
        '/api/attribution/arrival',
        new Blob([body], { type: 'application/json' })
      )
    } catch {
      // A failed count must never break the page.
    }
  }, [])

  return arrival
}
