'use client'

/**
 * Consent state for non-essential storage, in one place.
 *
 * PECR requires consent before anything non-essential is written to a visitor's
 * device. That covers the PostHog cookie and the Google tag, neither of which
 * should start without an explicit choice. Nothing here touches the network or a
 * third party; it only records the visitor's own decision.
 *
 * The choice lives in a first-party cookie rather than localStorage so the server
 * can read it later, and it carries a version so changing what we ask for
 * re-prompts everyone rather than silently inheriting an old agreement.
 *
 * Server-side tracking is deliberately NOT gated here: those events are recorded
 * from our own API against no client storage, so they are not consent-dependent.
 */

export type ConsentChoice = 'accepted' | 'rejected'
export type ConsentState = ConsentChoice | null

import { CONSENT_COOKIE_NAME as COOKIE_NAME, CONSENT_VERSION } from '@/lib/consent-cookie'

export { CONSENT_VERSION }
const SIX_MONTHS_SECONDS = 60 * 60 * 24 * 182

/** Fired on window whenever the visitor makes or changes their choice. */
export const CONSENT_EVENT = 'newsjack:consent'

export function readConsent(): ConsentState {
  if (typeof document === 'undefined') return null
  const raw = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1)

  if (!raw) return null
  const [version, choice] = decodeURIComponent(raw).split('.')
  // A choice made against an older banner does not answer the current question.
  if (version !== CONSENT_VERSION) return null
  return choice === 'accepted' || choice === 'rejected' ? choice : null
}

export function writeConsent(choice: ConsentChoice): void {
  if (typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie =
    `${COOKIE_NAME}=${CONSENT_VERSION}.${choice}; path=/; max-age=${SIX_MONTHS_SECONDS};` +
    ` SameSite=Lax${secure}`
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }))
}

export function clearConsent(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: null }))
}

/** True only when the visitor has actively accepted non-essential storage. */
export function hasConsent(): boolean {
  return readConsent() === 'accepted'
}

/**
 * Run `callback` now if consent is already granted, and again on every later
 * grant. Returns an unsubscribe function. Rejections are not delivered: callers
 * only ever need to know when they are allowed to start.
 */
export function onConsentGranted(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {}

  if (hasConsent()) callback()

  const handler = (event: Event) => {
    const detail = (event as CustomEvent<ConsentState>).detail
    if (detail === 'accepted') callback()
  }
  window.addEventListener(CONSENT_EVENT, handler)
  return () => window.removeEventListener(CONSENT_EVENT, handler)
}
