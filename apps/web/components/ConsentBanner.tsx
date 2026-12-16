'use client'

import { useEffect, useRef, useState } from 'react'
import { readConsent, writeConsent } from '@/lib/consent'

/**
 * Publishes the banner's height as `--consent-banner-height` while it is up, so
 * fixed layout such as the dashboard sidebar can end above it. Without this a
 * short viewport puts the banner over the sidebar's Sign out.
 */
function useBannerHeightVariable(visible: boolean) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const banner = ref.current
    if (!visible || !banner) return
    // Hidden by CSS before paint because a choice already exists (layout.tsx).
    if (document.documentElement.dataset.consent === 'set') return
    const root = document.documentElement
    const publish = () =>
      root.style.setProperty('--consent-banner-height', `${banner.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(banner)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--consent-banner-height')
    }
  }, [visible])

  return ref
}

/**
 * Consent banner for non-essential storage: the analytics cookie and the Google tag.
 *
 * Deliberate choices in the markup:
 * - Accept and Reject are the same size, same weight, same prominence. A prompt
 *   that only makes the easy button easy is not consent.
 * - No close button, no auto-accept, no accept-on-scroll, no pre-ticked box.
 * - Rendered on the server so it paints with the page instead of becoming the
 *   Largest Contentful Paint after hydration. A visitor who has already chosen
 *   never sees it: the head script in layout.tsx marks <html> before first
 *   paint and globals.css hides the banner, then the effect below unmounts it.
 */
export default function ConsentBanner() {
  const [visible, setVisible] = useState(true)
  const ref = useBannerHeightVariable(visible)

  useEffect(() => {
    setVisible(readConsent() === null)
  }, [])

  if (!visible) return null

  const choose = (choice: 'accepted' | 'rejected') => {
    writeConsent(choice)
    setVisible(false)
  }

  return (
    <div
      ref={ref}
      role="region"
      data-consent-banner
      aria-label="Cookie choices"
      className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-white/10 bg-[#0b0d10] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:inset-x-auto sm:left-4 sm:max-w-md"
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm leading-relaxed text-slate-300">
          One analytics cookie tells us which briefings and roasts get used, and we would add ad
          cookies only if we ever ran a campaign. Nothing non-essential loads until you choose. See
          our{' '}
          <a href="/privacy" className="text-emerald-400 underline-offset-2 hover:underline">
            privacy policy
          </a>
          .
        </p>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => choose('rejected')}
            className="flex-1 rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-slate-100 transition hover:border-white/40"
          >
            Reject non-essential
          </button>
          <button
            type="button"
            onClick={() => choose('accepted')}
            className="flex-1 rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-slate-100 transition hover:border-white/40"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}
