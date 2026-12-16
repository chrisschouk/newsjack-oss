/**
 * Newsjack analytics helper.
 *
 * Until 9 Aug 2026 newsjack captured `$pageview` and nothing else — there was
 * no way to tell whether anyone reached a conversion. Use `track()` for the
 * events below so the funnel is answerable.
 *
 * Rules:
 *  - Never pass personal data (email, name, article text) as a property.
 *  - Keep event names snake_case and stable; renaming one splits the funnel
 *    (SpotCheck lost its funnel exactly this way — see TOT-255).
 *  - Every action that can fail should emit BOTH a success and a failure
 *    event, so "broken" never looks identical to "nobody tried".
 *
 * posthog-js is about 230KB of script, so it is not in the page bundle. It is
 * fetched by `loadAnalytics()` once the visitor accepts non-essential storage.
 * Calls made before it arrives wait in a short queue and are sent in order when
 * it does. Without consent they are dropped, exactly as before.
 */

import type { PostHog } from 'posthog-js'
import { hasConsent } from '@/lib/consent'

export type NewsjackEvent =
  // Acquisition
  | 'lead_magnet_requested'
  | 'lead_magnet_delivered'
  | 'homepage_cta_clicked'
  | 'answer_engine_arrival'
  | 'briefing_optin_saved'
  | 'pricing_plan_selected'
  // Core product action
  | 'roast_started'
  | 'roast_completed'
  | 'roast_failed'
  | 'generate_started'
  | 'generate_completed'
  | 'generate_failed'
  // Account + revenue
  | 'signup_started'
  | 'signup_completed'
  | 'checkout_started'
  | 'checkout_completed'
  // Retention
  | 'briefing_opened'
  | 'export_to_tap'

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY
// Same-origin reverse proxy (see next.config.ts rewrites). Override only for deliberate direct.
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || '/ingest'
const POSTHOG_UI_HOST = process.env.NEXT_PUBLIC_POSTHOG_UI_HOST || 'https://eu.posthog.com'

/** A page that never loads the library must not grow an unbounded list. */
const MAX_QUEUED_CALLS = 50

type AnalyticsCall = (client: PostHog) => void

let client: PostHog | null = null
let loading: Promise<PostHog | null> | null = null
const queued: AnalyticsCall[] = []

/**
 * Local development and preview hosts must never reach the production project.
 * TAP learned this the hard way: localhost and *.vercel.app traffic sat
 * alongside real visitors in the same project, so every count included the
 * developer. Set NEXT_PUBLIC_POSTHOG_ALLOW_NON_PROD=true to opt in deliberately.
 */
function isNonProductionHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.vercel.app')
  )
}

function analyticsEnabled(): boolean {
  if (!POSTHOG_KEY) return false
  if (typeof window === 'undefined') return false
  if (process.env.NEXT_PUBLIC_POSTHOG_ALLOW_NON_PROD === 'true') return true
  return !isNonProductionHost(window.location.hostname)
}

/** True when PostHog may start on this page right now. */
function analyticsAllowed(): boolean {
  return analyticsEnabled() && hasConsent()
}

/**
 * Fetch and start posthog-js. Safe to call repeatedly: there is one load per
 * page. Does nothing until consent is granted, so the cookie is never written
 * early whoever calls it.
 */
export function loadAnalytics(): Promise<PostHog | null> {
  if (!analyticsAllowed()) return Promise.resolve(null)

  loading ??= import('posthog-js')
    .then(({ default: posthog }) => {
      if (!posthog.__loaded) {
        posthog.init(POSTHOG_KEY as string, {
          api_host: POSTHOG_HOST,
          ui_host: POSTHOG_UI_HOST,
          capture_pageview: false,
          capture_pageleave: true,
          // Session replay: inputs are masked, and any element marked
          // `data-ph-mask` has its text masked too.
          disable_session_recording: false,
          session_recording: {
            maskAllInputs: true,
            maskTextSelector: '[data-ph-mask]',
          },
        })
      }
      client = posthog
      for (const call of queued.splice(0)) call(posthog)
      return posthog
    })
    .catch(() => {
      // A blocked or failed script download must never break the page. A later
      // consent event can try again.
      loading = null
      queued.length = 0
      return null
    })

  return loading
}

/** Run a call now if PostHog is up, queue it if it can still arrive, else drop it. */
function withClient(call: AnalyticsCall): void {
  if (typeof window === 'undefined') return
  if (client) {
    call(client)
    return
  }
  if (!analyticsAllowed()) return
  if (queued.length < MAX_QUEUED_CALLS) queued.push(call)
}

/** Capture a product event. No-ops safely when analytics is not allowed. */
export function track(event: NewsjackEvent, properties?: Record<string, unknown>): void {
  withClient((posthog) => posthog.capture(event, properties))
}

/** Capture a `$pageview`. Only the PostHog provider's route listener calls this. */
export function trackPageview(url: string): void {
  withClient((posthog) => posthog.capture('$pageview', { $current_url: url }))
}

/** Associate the current browser with a signed-in user. */
export function identify(userId: string, properties?: Record<string, unknown>): void {
  withClient((posthog) => posthog.identify(userId, properties))
}

/** Clear identity on sign-out so the next visitor is not merged into this one. */
export function resetAnalytics(): void {
  withClient((posthog) => posthog.reset())
}
