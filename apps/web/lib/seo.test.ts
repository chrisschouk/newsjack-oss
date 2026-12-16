import { describe, expect, it } from 'vitest'
import { ANNUAL_GBP, MONTHLY_GBP } from '@/lib/billing/plans'
import { SKILLS_PACK_URL } from '@/lib/links'
import { articleJsonLd, formatUkDate, organization, pageMetadata, planOffers } from './seo'

describe('planOffers', () => {
  it('prices every monthly plan from the checkout table', () => {
    const prices = planOffers({ annualOnSale: false }).map((o) => [o.name, o.price])
    expect(prices).toEqual([
      ['Free', '0.00'],
      ['Creator (monthly)', MONTHLY_GBP.creator.toFixed(2)],
      ['Pro (monthly)', MONTHLY_GBP.pro.toFixed(2)],
      ['Agency (monthly)', MONTHLY_GBP.agency.toFixed(2)],
    ])
  })

  it('adds the annual plans only when they can be bought', () => {
    const names = planOffers({ annualOnSale: true }).map((o) => o.name)
    expect(names).toContain('Creator (annual)')
    expect(names).toContain('Pro (annual)')
    const annual = planOffers({ annualOnSale: true }).find((o) => o.name === 'Pro (annual)')
    expect(annual?.price).toBe(ANNUAL_GBP.pro?.toFixed(2))
  })
})

describe('organization', () => {
  it('ties the brand to its own profiles and a raster logo', () => {
    expect(organization.sameAs).toContain(SKILLS_PACK_URL)
    expect(organization.logo.url).toMatch(/\.png$/)
    expect(organization.parentOrganization.url).toBe('https://totalaudiopromo.com')
  })
})

describe('articleJsonLd', () => {
  it('carries the dates, image and author Google asks for', () => {
    const article = articleJsonLd({ headline: 'H', description: 'D', path: '/newsjacking/x' })
    expect(article.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(article.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(article.image).toBe('https://newsjack.cc/newsjacking/x/opengraph-image')
    expect(article.author.name).toBe('Total Audio Promo')
  })
})

describe('pageMetadata', () => {
  it('gives each page its own canonical and social URL', () => {
    const meta = pageMetadata({ title: 'Contact', description: 'd', path: '/contact' })
    expect(meta.alternates?.canonical).toBe('https://newsjack.cc/contact')
    expect(meta.openGraph?.url).toBe('https://newsjack.cc/contact')
    expect(meta.openGraph?.title).toBe('Contact | NewsJack')
  })

  it('formats dates the house way', () => {
    expect(formatUkDate('2026-11-08')).toBe('8 November 2026')
  })
})
