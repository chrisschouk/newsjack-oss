#!/usr/bin/env node
/**
 * Probes every feed in apps/web/lib/engine/sources.ts and reports the dead ones.
 *
 * The scanner skips a feed that fails, by design, so a publisher retiring a URL
 * costs nothing loudly and everything quietly: the industry it belonged to just
 * finds fewer stories. On 1 Sep 2026 six of sixty-nine feeds were broken, and the
 * list of six did not match the list that had been written down by hand. Two feeds
 * recorded as dead were fine; three nobody had noticed were not.
 *
 * A list maintained by hand rots. This is the same shape as check-migrations.mjs:
 * read-only, scheduled, and it reports rather than edits.
 *
 * Node built-ins only, so there is no install step to keep in step with a lockfile.
 *
 *   node scripts/check-feeds.mjs
 *
 * Exits non-zero when any feed fails, so CI shows it.
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCES_FILE = join(ROOT, 'apps/web/lib/engine/sources.ts')

// The scanner's own User-Agent (lib/engine/rss-parser.ts), so this reports what
// the scan sees. UK Music answers the scanner and drops the string used before.
const USER_AGENT = 'NewsJackBot/1.0 (+https://newsjack.cc)'
const TIMEOUT_MS = 15_000
const CONCURRENCY = 8
const RETRIES = 3
const RETRY_BACKOFF_MS = 4_000

/**
 * Statuses that mean "not now" rather than "never". A weekly job that fires once
 * gets a single sample of a rate limiter, and a 429 that would clear in ten
 * seconds reads as a dead feed for a week.
 */
const TRANSIENT = new Set([408, 425, 429, 500, 502, 503, 504])

/**
 * Feeds blocked from this runner's network, verified by fetching them from
 * elsewhere on the date recorded. These answer 403 or 429 to every User-Agent
 * from a datacentre IP, including a plain Safari one, which is what makes them
 * an egress problem rather than a publisher decision about our bot.
 *
 * Each entry carries a `until` date. The check warns while the date is in the
 * future and fails again once it passes, so "we know about it" cannot quietly
 * become "nobody has looked since 2026". Extend the date only with fresh
 * evidence that the feed still answers from another network.
 */
const EDGE_BLOCKED = [
  {
    url: 'https://venturebeat.com/feed/',
    detail: 'HTTP 429 from the runner',
    until: '2026-12-18',
    note: '429 to every UA, incl. Safari, from two Hetzner IPs; served fine via a third-party fetcher on 18 Sep 2026',
  },
  {
    url: 'https://www.marketingweek.com/feed/',
    detail: 'HTTP 403 from the runner',
    until: '2026-12-18',
    note: '403 to every UA from two Hetzner IPs; fetched fine elsewhere on 18 Sep 2026 — ask them, do not spoof',
  },
  {
    url: 'https://searchengineland.com/feed',
    detail: 'HTTP 403 from the runner',
    until: '2026-12-18',
    note: '403 to every UA from two Hetzner IPs; fetched fine elsewhere on 18 Sep 2026',
  },
  {
    url: 'https://thequietus.com/feed',
    detail: 'HTTP 403 from this box',
    until: '2026-12-18',
    note: '403 from one Hetzner IP, served fine via a third-party fetcher 18 Sep 2026; the CI runner did not report it, so the block is per-IP',
  },
  {
    url: 'https://www.brooklynvegan.com/feed/',
    detail: 'HTTP 415 from the runner',
    until: '2026-12-18',
    note: '415 from the CI runner; 200 with a valid RSS body from this box with the identical Accept header, and served fine via a third-party fetcher on 18 Sep 2026',
  },
  {
    url: 'https://accessaa.co.uk/feed/',
    detail: 'HTTP 401/403 from this box',
    until: '2026-12-18',
    note: '401 or 403 from one Hetzner IP, served fine via a third-party fetcher 18 Sep 2026; the CI runner did not report it, so the block is per-IP',
  },
]

function knownBlock(url) {
  const entry = EDGE_BLOCKED.find((e) => e.url === url)
  if (!entry) return null
  return { ...entry, current: new Date(entry.until + 'T00:00:00Z') > new Date() }
}

/**
 * Pulls the { name, url } pairs straight out of the source file rather than
 * importing it, which would need a TypeScript loader and the `@/` alias.
 */
async function readSources() {
  const text = await readFile(SOURCES_FILE, 'utf8')
  const pattern = /\{\s*name:\s*['"]([^'"]+)['"],\s*url:\s*['"]([^'"]+)['"]/g
  const sources = []
  for (const match of text.matchAll(pattern)) {
    sources.push({ name: match[1], url: match[2] })
  }
  return sources
}

async function probe(source) {
  let last = { ...source, ok: false, detail: 'not attempted' }
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    last = await probeOnce(source)
    if (last.ok) return last
    const transient = TRANSIENT.has(Number(last.detail?.replace('HTTP ', '')))
      || last.detail === 'timed out'
    if (!transient || attempt === RETRIES) return last
    await new Promise((resolve) => setTimeout(resolve, RETRY_BACKOFF_MS * attempt))
  }
  return last
}

async function probeOnce(source) {
  try {
    const response = await fetch(source.url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/xml, text/xml, */*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (!response.ok) {
      return { ...source, ok: false, detail: `HTTP ${response.status}` }
    }

    // A 200 is not enough. Two feeds returned a perfectly healthy 200 of HTML,
    // which the scanner parses into nothing at all.
    const body = (await response.text()).slice(0, 4000)
    if (!/<rss|<feed|<rdf:RDF/i.test(body)) {
      return { ...source, ok: false, detail: 'HTTP 200 but the body is not a feed' }
    }
    return { ...source, ok: true }
  } catch (error) {
    return { ...source, ok: false, detail: error.name === 'TimeoutError' ? 'timed out' : String(error.message ?? error) }
  }
}

async function main() {
  const sources = await readSources()
  if (sources.length === 0) {
    console.error(`No feeds found in ${SOURCES_FILE}. Has its shape changed?`)
    process.exit(1)
  }

  const results = []
  for (let i = 0; i < sources.length; i += CONCURRENCY) {
    results.push(...(await Promise.all(sources.slice(i, i + CONCURRENCY).map(probe))))
  }

  const broken = results.filter((r) => !r.ok)
  const known = broken.filter((r) => knownBlock(r.url)?.current)
  const overdue = broken.filter((r) => {
    const entry = knownBlock(r.url)
    return entry && !entry.current
  })
  const unknown = broken.filter((r) => !knownBlock(r.url))

  if (broken.length === 0) {
    console.log(`All ${results.length} feeds returned a parseable feed.`)
    return
  }

  if (known.length > 0) {
    console.log(
      `\n${known.length} feed(s) blocked from this runner's network. Recorded, verified from another network, and not counted as broken:\n`
    )
    for (const feed of known) {
      const entry = knownBlock(feed.url)
      console.log(`  ${feed.name}\n    ${feed.url}\n    ${feed.detail} — ${entry.note}`)
      console.log(`    recheck by ${entry.until}`)
    }
  }

  if (overdue.length > 0) {
    console.error(
      `\n${overdue.length} feed(s) recorded as blocked but past the recheck date. Look again, then extend or drop them:\n`
    )
    for (const feed of overdue) {
      console.error(`  ${feed.name}\n    ${feed.url}\n    ${feed.detail}`)
    }
  }

  if (unknown.length === 0 && overdue.length === 0) {
    console.log(`\n${results.length - known.length} of ${results.length} feeds checked; the rest are recorded blocks.`)
    return
  }

  console.error(`\n${unknown.length} of ${results.length} feeds are not returning a parseable feed:\n`)
  for (const feed of unknown) {
    console.error(`  ${feed.name}`)
    console.error(`    ${feed.url}`)
    console.error(`    ${feed.detail}`)
  }
  console.error(`
Check for a moved URL before deleting one: of the six found broken on
1 Sep 2026, three had simply moved. A publisher that answers a browser but not
us has decided not to be read by bots, and the answer to that is to ask them,
not to send a different User-Agent.

If it answers from another network but not this one, record it in EDGE_BLOCKED
with the evidence and a recheck date rather than leaving the job red.

Edit apps/web/lib/engine/sources.ts.`)
  process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
