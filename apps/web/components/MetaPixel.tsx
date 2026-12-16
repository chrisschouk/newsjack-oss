'use client'

import Script from 'next/script'
import { useEffect, useState } from 'react'
import { onConsentGranted } from '@/lib/consent'

/**
 * Meta Pixel, loaded only after the visitor accepts non-essential storage.
 *
 * The pixel was previously rendered straight from the layout, so it would have
 * loaded on the first page view with no choice offered. It writes `_fbp` to the
 * visitor's device, which PECR covers, so it waits for consent exactly as the
 * Google tag does.
 *
 * Without a pixel, Meta ads can only optimise for link clicks. Conversion
 * optimisation and retargeting audiences both need it collecting first.
 */
export default function MetaPixel({ pixelId }: { pixelId: string }) {
  const [granted, setGranted] = useState(false)

  useEffect(() => onConsentGranted(() => setGranted(true)), [])

  if (!granted) return null

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`
        !function(f,b,e,v,n,t,s)
        {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
        n.callMethod.apply(n,arguments):n.queue.push(arguments)};
        if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
        n.queue=[];t=b.createElement(e);t.async=!0;
        t.src=v;s=b.getElementsByTagName(e)[0];
        s.parentNode.insertBefore(t,s)}(window,document,'script',
        'https://connect.facebook.net/en_US/fbevents.js');
        fbq('init', '${pixelId}');
        fbq('track', 'PageView');
      `}
    </Script>
  )
}
