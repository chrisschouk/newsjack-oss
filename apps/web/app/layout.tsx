import type { Metadata } from 'next'
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google'
import { SiteBanner } from '@/components/SiteBanner'
import './globals.css'
import PostHogProvider from '../components/PostHogProvider'
import GoogleAnalytics from '../components/GoogleAnalytics'
import MetaPixel from '../components/MetaPixel'
import ConsentBanner from '../components/ConsentBanner'
import { WebMCPProvider } from '../components/WebMCPProvider'
import { annualOnSale } from '@/lib/billing/plans'
import { CONSENT_MARKER_SCRIPT } from '@/lib/consent-cookie'
import { NEWSJACK_PRICES } from '@/lib/stripe'
import { ORG_ID, SITE, WEBSITE_ID, founder, organization, softwareApplication } from '@/lib/seo'

const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
// Unset by default. Meta ads can only optimise for link clicks until this is
// collecting, so it goes in before any conversion campaign runs.
const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'NewsJack: the newsjacking tool for music industry news',
    template: '%s | NewsJack',
  },
  description:
    'NewsJack reads the music trade press every few minutes, scores each story for the artists and clients you work with, and drafts the post in your voice before the moment passes.',
  applicationName: 'NewsJack',
  authors: [{ name: 'Chris Schofield', url: 'https://newsjack.cc/about' }],
  creator: 'Total Audio Promo',
  publisher: 'Total Audio Promo',
  icons: {
    icon: '/favicon.svg',
    apple: '/brand/newsjack-icon.png',
  },
  // No og:url or page-specific titles here: pages set their own through
  // pageMetadata() in lib/seo.ts. A root og:url made every page that forgot
  // one claim to be the homepage when shared.
  openGraph: {
    type: 'website',
    locale: 'en_GB',
    siteName: 'NewsJack',
    title: "NewsJack: post about the news while it's still news",
    description:
      'The newsjacking tool for music industry news. Scored stories from the trade press and a drafted post in your voice.',
  },
  twitter: {
    card: 'summary_large_image',
    title: "NewsJack: post about the news while it's still news",
    description: 'Scored music industry stories and a drafted post in your voice.',
  },
  robots: {
    index: true,
    follow: true,
    'max-image-preview': 'large',
    'max-snippet': -1,
  },
  metadataBase: new URL('https://newsjack.cc'),
  verification: {
    google: 'o4lFAMLkpZ1mD1AFWCTRUcqweM2MaIJnanJhWwdQXCE',
  },
}

// Site-wide structured data for search and answer engines. Organization,
// founder and plan offers come from lib/seo.ts, which prices the offers from
// the same table checkout uses, so the markup cannot quote a price the
// pricing page does not.
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    organization,
    founder,
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      url: SITE,
      name: 'NewsJack',
      alternateName: ['NewsJack.cc', 'newsjack.cc'],
      inLanguage: 'en-GB',
      publisher: { '@id': ORG_ID },
    },
    softwareApplication({ annualOnSale: annualOnSale(NEWSJACK_PRICES) }),
    {
      '@type': 'WebAPI',
      '@id': `${SITE}/#webapi`,
      name: 'NewsJack Music PR API & MCP Server',
      url: `${SITE}/api`,
      documentation: `${SITE}/auth.md`,
      provider: { '@id': ORG_ID },
    },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      suppressHydrationWarning
      lang="en-GB"
      data-theme="newsjack"
      className={`${inter.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: CONSENT_MARKER_SCRIPT }} />
        {/* Both load nothing until the visitor accepts non-essential storage. */}
        {gaId && <GoogleAnalytics gaId={gaId} />}
        {metaPixelId && <MetaPixel pixelId={metaPixelId} />}
      </head>
      <body className="antialiased min-h-screen bg-[#060709] text-slate-100 font-sans">
        <SiteBanner />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <PostHogProvider>
          <WebMCPProvider />
          {children}
        </PostHogProvider>
        <ConsentBanner />
      </body>
    </html>
  )
}
