#!/usr/bin/env node
/**
 * Does every indexable page template ship an Open Graph image that resolves?
 *
 * Why this exists. On 6 Sep 2026 seven page families on newsjack.cc carried
 * an Open Graph title and no Open Graph image: pricing, roast, both
 * programmatic-SEO families and all ninety indexable briefings. Next.js
 * merges metadata by top-level key, so a page that declared its own
 * `openGraph` block dropped the root image along with the rest of the block,
 * and nothing in the repo could see it because the root image existed and
 * the page's block was well formed. Only the served HTML knew. The briefing
 * article schema also pointed its publisher logo at /og.png, a file that has
 * never existed, and carried no image at all, which Google's Article rich
 * result requires.
 *
 * This fetches one live page per template as a social scraper would (Next
 * streams metadata into the body for browsers and for Googlebot, and blocks
 * for scrapers that cannot stream, so the user agent matters), reads the
 * og:image out of the head, and fetches the image. Where the page carries a NewsArticle block it also checks the
 * article image and the publisher logo resolve.
 *
 * Marked slow because it makes twenty-odd requests to production and answers
 * for deployed main, not for the branch CI is checking. Run it after a
 * deploy: `pnpm check og-images`.
 */

export const ORIGIN = process.env.NEWSJACK_ORIGIN || 'https://newsjack.cc'
/**
 * A social scraper, not a search crawler. Next streams metadata into the body
 * for anything it believes can run JavaScript, and Googlebot is on that list,
 * so on a `force-dynamic` page (/alternatives) a Googlebot fetch finds no
 * og:image in the head even though the page ships one. Scrapers that cannot
 * stream, Facebook's and Twitter's among them, get the metadata blocking in
 * the head, and they are the consumers of og:image, so this probe asks as
 * one of them. Verified against the 6 Sep 2026 preview deployment.
 */
export const CRAWLER_UA =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'

/** One URL per page template, so a fault in a family shows once rather than ninety times. */
export const TEMPLATES = [
  '/',
  '/pricing',
  '/roast',
  '/free-playbook',
  '/mcp',
  '/newsjacking',
  '/newsjacking/independent-artists',
  '/newsjacking/examples',
  '/about',
  '/contact',
  '/alternatives',
  '/alternatives/google-alerts',
  '/briefings',
]

export const meta = {
  id: 'og-images',
  question: 'Does every indexable page template ship an Open Graph image that resolves?',
  reads: `the served HTML of ${ORIGIN} and its images`,
  cost: 'slow',
}

const TIMEOUT_MS = 20_000

/** The first og:image in the document head, or null. */
export function ogImageOf(html) {
  const head = html.split('</head>')[0]
  const match = head.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)
  return match ? match[1].replace(/&amp;/g, '&') : null
}

/** Every NewsArticle block on the page, parsed; malformed blocks are skipped. */
export function newsArticlesOf(html) {
  const blocks = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) ?? []
  const articles = []
  for (const block of blocks) {
    try {
      const json = JSON.parse(block.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''))
      if (json['@type'] === 'NewsArticle') articles.push(json)
    } catch {
      // Not this probe's question.
    }
  }
  return articles
}

/** The newest briefing the sitemap lists, so the article template is checked on a real page. */
export function latestBriefingPath(html) {
  const dates = Array.from(html.matchAll(/\/briefings\/(\d{4}-\d{2}-\d{2})/g), (m) => m[1])
  if (dates.length === 0) return null
  return `/briefings/${dates.sort().at(-1)}`
}

async function fetchText(fetchImpl, url) {
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': CRAWLER_UA },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return { status: res.status, text: res.ok ? await res.text() : '' }
}

async function resolves(fetchImpl, url) {
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': CRAWLER_UA },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const type = res.headers.get('content-type') ?? ''
    return res.ok && type.startsWith('image/') ? null : `${res.status} ${type || 'no content-type'}`
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

/** The faults on one page, as lines; empty means the page is fine. */
export async function checkPage(path, fetchImpl = fetch) {
  const page = await fetchText(fetchImpl, `${ORIGIN}${path}`)
  if (page.status !== 200) return [`${path}: page answered ${page.status}`]

  const faults = []
  const image = ogImageOf(page.text)
  if (!image) faults.push(`${path}: no og:image in the head`)
  else {
    const why = await resolves(fetchImpl, new URL(image, ORIGIN).toString())
    if (why) faults.push(`${path}: og:image does not resolve (${why}): ${image}`)
  }

  for (const article of newsArticlesOf(page.text)) {
    const images = [].concat(article.image ?? [])
    if (images.length === 0) faults.push(`${path}: NewsArticle has no image`)
    const logo = article.publisher?.logo?.url
    if (!logo) faults.push(`${path}: NewsArticle publisher has no logo`)
    else {
      const why = await resolves(fetchImpl, new URL(logo, ORIGIN).toString())
      if (why) faults.push(`${path}: NewsArticle logo does not resolve (${why}): ${logo}`)
    }
  }
  return faults
}

export async function run({ fetchImpl = fetch } = {}) {
  // Dated briefings are noindex and left out of the sitemap (TOT-475), so find the
  // newest one from the /briefings index, which links every date.
  const index = await fetchText(fetchImpl, `${ORIGIN}/briefings`)
  const briefing = index.status === 200 ? latestBriefingPath(index.text) : null
  const paths = briefing ? [...TEMPLATES, briefing] : TEMPLATES

  const faults = []
  for (const path of paths) faults.push(...(await checkPage(path, fetchImpl)))
  if (!briefing)
    faults.push('/briefings links no dated briefing, so the article template was not checked')

  if (faults.length === 0) {
    return {
      ok: true,
      summary: `every one of ${paths.length} page templates carries an Open Graph image that resolves`,
      detail: [],
    }
  }
  return {
    ok: false,
    summary: `${faults.length} Open Graph fault(s) across ${paths.length} page templates`,
    detail: faults,
  }
}
