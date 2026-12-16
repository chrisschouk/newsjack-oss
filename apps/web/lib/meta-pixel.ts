'use client'

import { hasConsent } from '@/lib/consent'

/**
 * Meta pixel events, for the paid-social funnel.
 *
 * Three rules, all deliberate:
 *
 * 1. Nothing fires without consent, and the Meta script is never requested before
 *    it. A conversion that counts non-humans teaches the algorithm to buy the
 *    wrong traffic, which is the fastest way to waste a small budget.
 * 2. Nothing fires without NEXT_PUBLIC_META_PIXEL_ID, so this is inert until Chris
 *    creates the ad account. An unwired pixel that silently reports nothing is
 *    worse than no pixel, because it looks like it works.
 * 3. One event per name per session. Re-running the roast is one person, not three
 *    conversions.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID
const SESSION_KEY = 'nj_meta_fired'

interface FbqFn {
  (...args: unknown[]): void
  queue: unknown[]
  push: unknown
  loaded: boolean
  version: string
  callMethod?: (...args: unknown[]) => void
}

declare global {
  interface Window {
    fbq?: FbqFn
    _fbq?: FbqFn
  }
}

function alreadyFired(event: string): boolean {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as string[]).includes(event) : false
  } catch {
    return false
  }
}

function rememberFired(event: string): void {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    const list = raw ? (JSON.parse(raw) as string[]) : []
    if (!list.includes(event)) list.push(event)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(list))
  } catch {
    // Private mode or storage disabled. Fire once per page load instead.
  }
}

/** Load and initialise the pixel exactly once, and only ever after consent. */
function ensurePixel(pixelId: string): void {
  if (typeof document === 'undefined' || window.fbq) return

  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args)
    else fbq.queue.push(args)
  } as FbqFn
  fbq.queue = []
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'

  window.fbq = fbq
  window._fbq = fbq

  const script = document.createElement('script')
  script.async = true
  script.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(script)

  window.fbq('init', pixelId)
}

/**
 * Fire one Meta event. Use a standard event name where one fits, because Meta's
 * models handle them better than custom names; `Lead` is the honest match for a
 * stranger completing a roast.
 */
export function fireMetaEvent(
  event: string,
  params?: Record<string, unknown>,
  kind: 'track' | 'trackCustom' = 'track'
): void {
  if (typeof window === 'undefined') return
  if (!PIXEL_ID) return
  if (!hasConsent()) return
  if (alreadyFired(event)) return

  rememberFired(event)
  ensurePixel(PIXEL_ID)
  window.fbq?.(kind, event, params)
}
