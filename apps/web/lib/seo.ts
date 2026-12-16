/**
 * One place for the facts every page's metadata and structured data repeat:
 * the origin, the organisation, the person behind it, and the shapes Google
 * reads (Organization, SoftwareApplication offers, Article).
 *
 * Before this file each page hand-built its own Article block with a
 * favicon.svg logo, no dates and no image, the pricing page carried a second
 * SoftwareApplication that disagreed with the root one, and pages without
 * their own `openGraph` block inherited the homepage's og:title and og:url.
 * `docs/SEO.md` is the human-readable side of this file.
 */

import type { Metadata } from 'next'
import { ANNUAL_GBP, MONTHLY_GBP } from '@/lib/billing/plans'
import { CHROME_STORE_URL, SKILLS_PACK_URL } from '@/lib/links'

export const SITE = 'https://newsjack.cc'
export const SITE_NAME = 'NewsJack'
export const ORG_ID = `${SITE}/#organization`
export const WEBSITE_ID = `${SITE}/#website`
export const APP_ID = `${SITE}/#software`

/** A raster logo: Google's logo guidelines want at least 112px, and an SVG favicon is not one. */
export const LOGO_URL = `${SITE}/brand/newsjack-icon.png`

/** The site-wide social card (app/opengraph-image.tsx). */
export const DEFAULT_OG_IMAGE = `${SITE}/opengraph-image`
export const DEFAULT_OG_ALT = 'NewsJack: music industry news, scored daily'

/** Profiles that are NewsJack's own, so search engines can tie the name to this site. */
export const SAME_AS = [
  SKILLS_PACK_URL,
  CHROME_STORE_URL,
  'https://www.npmjs.com/package/newsjack-mcp',
]

/**
 * Dates the guide content was first published and last edited. Bump
 * `GUIDES_UPDATED` when you change the copy in newsjacking-pseo.ts or
 * alternatives-pseo.ts; it feeds the visible "Last updated" line and the
 * Article dateModified, so the two cannot disagree.
 */
export const GUIDES_PUBLISHED = '2026-09-09'
export const GUIDES_UPDATED = '2026-11-08'

/** "8 November 2026", the house date format. */
export function formatUkDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export const founder = { '@type': 'Organization', name: 'Total Audio Promo', url: 'https://totalaudiopromo.com' } as const

export const organization = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE_NAME,
  url: SITE,
  logo: { '@type': 'ImageObject', url: LOGO_URL, width: 512, height: 512 },
  description:
    'NewsJack is a newsjacking tool for the music industry. It reads the music trade press, scores each story for the people you work with, and drafts the post in your voice.',
  founder,
  parentOrganization: {
    '@type': 'Organization',
    name: 'Total Audio Promo',
    url: 'https://totalaudiopromo.com',
  },
  sameAs: SAME_AS,
} as const

interface OfferInput {
  annualOnSale: boolean
}

/** Every plan a visitor can actually buy, priced from the same table checkout uses. */
export function planOffers({ annualOnSale }: OfferInput) {
  const offer = (name: string, price: number, unit: 'MON' | 'ANN') => ({
    '@type': 'Offer',
    name,
    price: price.toFixed(2),
    priceCurrency: 'GBP',
    url: `${SITE}/pricing`,
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price: price.toFixed(2),
      priceCurrency: 'GBP',
      billingDuration: 1,
      unitCode: unit,
    },
  })
  const offers = [
    { '@type': 'Offer', name: 'Free', price: '0.00', priceCurrency: 'GBP', url: `${SITE}/pricing` },
    offer('Creator (monthly)', MONTHLY_GBP.creator, 'MON'),
    offer('Pro (monthly)', MONTHLY_GBP.pro, 'MON'),
    offer('Agency (monthly)', MONTHLY_GBP.agency, 'MON'),
  ]
  if (annualOnSale && ANNUAL_GBP.creator && ANNUAL_GBP.pro) {
    offers.push(offer('Creator (annual)', ANNUAL_GBP.creator, 'ANN'))
    offers.push(offer('Pro (annual)', ANNUAL_GBP.pro, 'ANN'))
  }
  return offers
}

export function softwareApplication(input: OfferInput) {
  return {
    '@type': 'SoftwareApplication',
    '@id': APP_ID,
    name: SITE_NAME,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Newsjacking and music industry news monitoring',
    operatingSystem: 'Web, Chrome',
    url: SITE,
    image: LOGO_URL,
    description:
      'Hosted newsjacking tool for music PR: reads the music trade press around the clock, scores every story for relevance and urgency, and drafts posts for X and LinkedIn that you approve before anything is published.',
    publisher: { '@id': ORG_ID },
    offers: planOffers(input),
  }
}

interface ArticleInput {
  headline: string
  description: string
  path: string
  /** Absolute or site-relative image; defaults to the route's opengraph-image. */
  image?: string
  datePublished?: string
  dateModified?: string
}

/** Article markup for the guides and comparisons, with the fields Google's Article docs ask for. */
export function articleJsonLd({
  headline,
  description,
  path,
  image,
  datePublished = GUIDES_PUBLISHED,
  dateModified = GUIDES_UPDATED,
}: ArticleInput) {
  const url = `${SITE}${path}`
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description,
    url,
    mainEntityOfPage: url,
    image: image ? new URL(image, SITE).toString() : `${url}/opengraph-image`,
    datePublished,
    dateModified,
    inLanguage: 'en-GB',
    author: founder,
    publisher: { '@id': ORG_ID, '@type': 'Organization', name: SITE_NAME, logo: LOGO_URL },
    isPartOf: { '@id': WEBSITE_ID },
  }
}

export function breadcrumbJsonLd(trail: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((step, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: step.name,
      item: `${SITE}${step.path}`,
    })),
  }
}

export function faqJsonLd(faqs: ReadonlyArray<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  }
}

interface PageMetaInput {
  /** The <title> before the " | NewsJack" template suffix. */
  title: string
  description: string
  /** Site-relative path, '' for the homepage. */
  path: string
  /** Title for social cards when it should differ from the page title. */
  socialTitle?: string
  type?: 'website' | 'article'
  /** Skip the " | NewsJack" suffix (the title already names the brand). */
  absoluteTitle?: boolean
  /**
   * False for a route with its own opengraph-image file. Next uses a file
   * image only when the page's openGraph has no `images` key, so naming the
   * default here would hide the route's own card.
   */
  defaultImage?: boolean
}

/**
 * Title, description, canonical and matching Open Graph and Twitter fields.
 * A page that sets only `title` inherits the homepage's og:title and og:url
 * from the root layout, which is how /contact and /mcp shared the homepage's
 * social card text until 8 November 2026.
 */
export function pageMetadata({
  title,
  description,
  path,
  socialTitle,
  type = 'website',
  absoluteTitle = false,
  defaultImage = true,
}: PageMetaInput): Metadata {
  const url = `${SITE}${path}`
  // Setting `openGraph` on a page drops the root opengraph-image, so name it
  // here unless the route ships its own (see `defaultImage`).
  const images = defaultImage
    ? [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: DEFAULT_OG_ALT }]
    : undefined
  const social = socialTitle ?? (absoluteTitle ? title : `${title} | ${SITE_NAME}`)
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: social,
      description,
      url,
      type,
      siteName: SITE_NAME,
      locale: 'en_GB',
      ...(images ? { images } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: social,
      description,
      ...(images ? { images } : {}),
    },
  }
}
