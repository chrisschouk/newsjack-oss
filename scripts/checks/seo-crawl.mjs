#!/usr/bin/env node
/**
 * Is every URL in the live sitemap a page Google can index, and does each one
 * say clearly what it is?
 *
 * Why this exists. Between 9 September and 8 November 2026 the sitemap sat
 * "pending" in Search Console and nobody noticed for two months, and /alternatives
 * served its title, description and canonical in the body instead of the head
 * to Googlebot because the page was force-dynamic. Each of those held in the
 * code and failed in the served HTML, which only a crawl of the live site sees.
 * docs/SEO.md lists what this checks and what it cannot (Search Console state).
 *
 * For each sitemap URL, fetched as Googlebot: answers 200 with no redirect,
 * title, description and canonical in the head, canonical pointing at itself,
 * no noindex in the meta robots or X-Robots-Tag, exactly one h1, and a title
 * and description no other sitemap page uses. Then robots.txt names the
 * sitemap, a trailing-slash URL redirects, and the www host redirects to the
 * apex.
 *
 * Slow: one request per sitemap URL against production. `pnpm check seo-crawl`.
 */

export const ORIGIN = process.env.NEWSJACK_ORIGIN || 'https://newsjack.cc'
const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
const TIMEOUT_MS = 20_000

export const meta = {
  id: 'seo-crawl',
  question:
    'Is every sitemap URL indexable, self-canonical and uniquely titled in the served HTML?',
  reads: `${ORIGIN}/sitemap.xml, robots.txt and every page the sitemap lists`,
  cost: 'slow',
}

const decode = (text) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim()

/** What a crawler reads from one page's HTML. */
export function readPage(html) {
  const head = html.split('</head>')[0]
  const title = head.match(/<title[^>]*>([^<]*)<\/title>/)?.[1]
  const description = head.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/)?.[1]
  const canonical = head.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1]
  const robots = html.match(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/)?.[1] ?? ''
  const h1s = (html.match(/<h1[\s>]/g) ?? []).length
  return {
    title: title ? decode(title) : null,
    description: description ? decode(description) : null,
    canonical: canonical ? decode(canonical) : null,
    robots,
    h1s,
  }
}

const normalise = (url) => url.replace(/\/$/, '')

/** The faults on one page, as lines; empty means the page is fine. */
export function pageFaults(url, status, headers, page) {
  const faults = []
  if (status !== 200) return [`${url}: answered ${status}`]
  if (!page.title) faults.push(`${url}: no <title> in the head`)
  if (!page.description) faults.push(`${url}: no meta description in the head`)
  if (!page.canonical) faults.push(`${url}: no canonical in the head`)
  else if (normalise(page.canonical) !== normalise(url)) {
    faults.push(`${url}: canonical points at ${page.canonical}`)
  }
  if (/noindex/i.test(page.robots)) faults.push(`${url}: meta robots says ${page.robots}`)
  const xRobots = headers.get('x-robots-tag') ?? ''
  if (/noindex/i.test(xRobots)) faults.push(`${url}: X-Robots-Tag says ${xRobots}`)
  if (page.h1s !== 1) faults.push(`${url}: ${page.h1s} h1 elements`)
  return faults
}

/** Titles or descriptions used by more than one page. */
export function duplicateFaults(pages) {
  const faults = []
  for (const field of ['title', 'description']) {
    const seen = new Map()
    for (const [url, page] of pages) {
      if (!page[field]) continue
      seen.set(page[field], [...(seen.get(page[field]) ?? []), url])
    }
    for (const [value, urls] of seen) {
      if (urls.length > 1) faults.push(`duplicate ${field} "${value}" on ${urls.join(', ')}`)
    }
  }
  return faults
}

async function get(fetchImpl, url) {
  return fetchImpl(url, {
    headers: { 'User-Agent': GOOGLEBOT },
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

async function hostFaults(fetchImpl) {
  const faults = []
  const robots = await get(fetchImpl, `${ORIGIN}/robots.txt`)
  const robotsText = robots.ok ? await robots.text() : ''
  if (!robotsText.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) {
    faults.push('robots.txt does not name the sitemap')
  }
  const slash = await get(fetchImpl, `${ORIGIN}/pricing/`)
  if (slash.status !== 308 && slash.status !== 301) {
    faults.push(`/pricing/ answered ${slash.status}, expected a redirect to /pricing`)
  }
  const www = await get(fetchImpl, ORIGIN.replace('://', '://www.'))
  if (www.status !== 301 && www.status !== 308) {
    faults.push(`the www host answered ${www.status}, expected a redirect to the apex`)
  }
  return faults
}

export async function run({ fetchImpl = fetch } = {}) {
  const sitemap = await get(fetchImpl, `${ORIGIN}/sitemap.xml`)
  if (!sitemap.ok) {
    return { ok: null, summary: `sitemap answered ${sitemap.status}`, detail: [] }
  }
  const urls = Array.from((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1])

  const faults = []
  const pages = []
  for (const url of urls) {
    const res = await get(fetchImpl, url)
    const page = readPage(res.status === 200 ? await res.text() : '')
    pages.push([url, page])
    faults.push(...pageFaults(url, res.status, res.headers, page))
  }
  faults.push(...duplicateFaults(pages))
  faults.push(...(await hostFaults(fetchImpl)))

  if (faults.length === 0) {
    return {
      ok: true,
      summary: `all ${urls.length} sitemap URLs are indexable, self-canonical and uniquely titled`,
      detail: [],
    }
  }
  return {
    ok: false,
    summary: `${faults.length} SEO fault(s) across ${urls.length} sitemap URLs`,
    detail: faults,
  }
}
