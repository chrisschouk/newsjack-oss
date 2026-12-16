'use client'

import Script from 'next/script'
import { useEffect, useState } from 'react'
import { onConsentGranted } from '@/lib/consent'

/**
 * Google tag, loaded only after the visitor accepts non-essential storage.
 *
 * The tag was previously rendered straight from the layout, so it loaded on the
 * first page view with no choice offered. Now nothing is requested from Google
 * until consent exists; this is basic consent mode. If we ever move to GTM or
 * advanced consent mode, consent defaults must be set to denied before any
 * Google script runs, not after.
 */
export default function GoogleAnalytics({ gaId }: { gaId: string }) {
  const [granted, setGranted] = useState(false)

  useEffect(() => onConsentGranted(() => setGranted(true)), [])

  if (!granted) return null

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${gaId}');
        `}
      </Script>
    </>
  )
}
