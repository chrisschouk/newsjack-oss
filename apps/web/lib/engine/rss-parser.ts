/**
 * RSS/Atom feed parser — extracted from the scan engine so it can be tested
 * independently and swapped for a library or a test stub.
 *
 * One adapter exists today (HttpRssParser). The seam is real: a second
 * adapter (in-memory FakeRssParser for tests) lives in the test file, and a
 * third (a proper XML library) would replace the current regex parser without
 * changing scan.ts at all.
 */

import { cleanSummary, decodeHTMLEntities, stripHtml, usefulSummary } from '@/lib/summary'
import { resolvePublicFeedUrl } from '@/lib/engine/feed-url'
import { publisherTitle } from '@/lib/engine/aggregator-title'

export interface FeedItem {
  title: string
  link: string
  summary: string
  pubDate: string
  /** Who published it, when an aggregator such as Google News names them. */
  publisher?: string
}

/**
 * Seam for feed parsing. Production uses HttpRssParser; tests can swap in a
 * parser that returns known fixtures.
 */
export interface RssParser {
  /** Fetch and parse a feed URL into items. Returns [] on error. */
  parse(url: string): Promise<FeedItem[]>
}

// ── Helpers ──

/**
 * Strip CDATA wrappers and normalise to ISO 8601. Feeds like Apple's newsroom
 * wrap pubDate in <![CDATA[...]]>; passing the raw string to Postgres
 * timestamptz fails with 22007. Fall back to now() on unparseable dates.
 */
export function cleanDate(raw: string): string {
  const stripped = raw.replace(/<!\[CDATA\[|\]\]>/g, '').trim()
  const parsed = new Date(stripped)
  return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString()
}

/**
 * Titles arrive with the same escaping problems as descriptions, just less
 * often, so they go through the same decode-then-strip path.
 */
export function cleanTitle(raw: string): string {
  return stripHtml(raw.replace(/<!\[CDATA\[|\]\]>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Links are escaped like any other XML text: Digiday sends `&#038;` between query parameters. */
function cleanLink(raw: string): string {
  return decodeHTMLEntities(withoutCdata(raw)).trim()
}

/** Without its CDATA markers. The Line of Best Fit closes one mid-description. */
function withoutCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[|\]\]>/g, '')
}

const MAX_REDIRECTS = 3
export const MAX_FEED_BYTES = 2 * 1024 * 1024
const USER_AGENT = 'NewsJackBot/1.0 (+https://newsjack.cc)'

/**
 * A feed that is down, blocked or unusable today. These recur every tick for
 * as long as the publisher stays that way, so they log as one-line warnings
 * rather than flooding the error clusters with stack traces.
 */
class FeedUnavailableError extends Error {}

/**
 * Network failures underneath fetch's generic "fetch failed". Hacker News
 * (hnrss.org) times out on connect several times a day, and each one landed
 * in the error clusters as a full stack trace: 131 in the week to 13 Dec 2026.
 */
const NETWORK_FAILURE_CODES = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
])

function isNetworkFailure(error: Error): boolean {
  const cause = (error as { cause?: { code?: unknown } }).cause
  return typeof cause?.code === 'string' && NETWORK_FAILURE_CODES.has(cause.code)
}

/** "fetch failed (UND_ERR_CONNECT_TIMEOUT)" says more in one line than "fetch failed". */
function feedFailureText(error: Error): string {
  const code = (error as { cause?: { code?: unknown } }).cause?.code
  return typeof code === 'string' ? `${error.message} (${code})` : error.message
}

function isExpectedFeedFailure(error: unknown): error is Error {
  if (error instanceof FeedUnavailableError) return true
  if (!(error instanceof Error)) return false
  return error.name === 'TimeoutError' || error.name === 'AbortError' || isNetworkFailure(error)
}

function isRedirect(response: Response): boolean {
  return response.status >= 300 && response.status < 400
}

async function fetchFeed(url: string): Promise<Response> {
  let current = url
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const safeUrl = await resolvePublicFeedUrl(current)
    const response = await fetch(safeUrl, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      next: { revalidate: 0 },
    })
    if (!isRedirect(response)) return response

    const location = response.headers.get('location')
    if (!location) return response
    current = new URL(location, safeUrl).toString()
  }
  throw new FeedUnavailableError(`Feed exceeded ${MAX_REDIRECTS} redirects.`)
}

async function readCapped(response: Response): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: '', truncated: false }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  while (bytes < MAX_FEED_BYTES) {
    const chunk = await reader.read()
    if (chunk.done) return { text: text + decoder.decode(), truncated: false }
    const value = chunk.value.subarray(0, MAX_FEED_BYTES - bytes)
    bytes += value.byteLength
    text += decoder.decode(value, { stream: true })
  }
  await reader.cancel()
  return { text: text + decoder.decode(), truncated: true }
}

/**
 * Cut a truncated feed back to its last complete item. Feeds list newest
 * first, so the head of an oversized feed (Podnews runs past 2MB) still holds
 * every item the scan would have kept.
 */
function salvageCompleteItems(xml: string): string {
  let end = -1
  for (const match of xml.matchAll(/<\/(?:item|entry)\s*>/gi)) {
    end = match.index + match[0].length
  }
  if (end < 0)
    throw new FeedUnavailableError('Feed is too large and no complete item fits the cap.')
  return xml.slice(0, end)
}

async function readFeedBody(response: Response): Promise<string> {
  const { text, truncated } = await readCapped(response)
  return truncated ? salvageCompleteItems(text) : text
}

const RSS_TITLE = /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i
const RSS_LINK = /<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i
const RSS_DESCRIPTION = /<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i
const RSS_PUB_DATE = /<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i
/** The article itself, which some feeds send beside or instead of a description. */
const RSS_CONTENT = /<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i
/** The original publisher, which aggregators such as Google News name. */
const RSS_SOURCE = /<source[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/source>/i

/** The description, or the opening of the article when the description says nothing new. */
function rssSummary(content: string, title: string): string {
  const description = usefulSummary(title, withoutCdata(content.match(RSS_DESCRIPTION)?.[1] ?? ''))
  if (description) return description
  const article = content.match(RSS_CONTENT)?.[1] ?? ''
  return usefulSummary(title, withoutCdata(article))
}

/** One RSS <item>, or null when it has no title or link, or is a social post. */
function rssItem(content: string): FeedItem | null {
  const titleMatch = content.match(RSS_TITLE)
  const linkMatch = content.match(RSS_LINK)
  if (!titleMatch || !linkMatch) return null

  const sourceMatch = content.match(RSS_SOURCE)
  const publisher = sourceMatch ? cleanTitle(sourceMatch[1]) : null
  const title = publisherTitle(cleanTitle(titleMatch[1]), publisher)
  if (!title) return null

  const pubDateMatch = content.match(RSS_PUB_DATE)
  return {
    title,
    link: cleanLink(linkMatch[1]),
    summary: rssSummary(content, title),
    pubDate: pubDateMatch ? cleanDate(pubDateMatch[1]) : new Date().toISOString(),
    ...(publisher ? { publisher } : {}),
  }
}

// ── Production adapter ──

/**
 * Regex-based RSS + Atom parser. Uses inline regex because no XML-parser
 * dependency was worth adding for two feed formats; if that calculation changes
 * (e.g. JSON Feed support is needed), swap the implementation behind the same
 * RssParser interface.
 */
export class HttpRssParser implements RssParser {
  /** Maximum items to return per feed. */
  private readonly maxItems: number

  constructor(maxItems = 10) {
    this.maxItems = maxItems
  }

  async parse(url: string): Promise<FeedItem[]> {
    try {
      const response = await fetchFeed(url)

      if (!response.ok) {
        console.warn(`Failed to fetch ${url}: ${response.status}`)
        return []
      }

      const text = await readFeedBody(response)
      const items: FeedItem[] = []

      // RSS items
      this.parseRssItems(text, items)
      // Atom entries (may add to the same array)
      this.parseAtomEntries(text, items)

      return items.slice(0, this.maxItems)
    } catch (error) {
      if (isExpectedFeedFailure(error))
        console.warn(`Error parsing ${url}: ${feedFailureText(error)}`)
      else console.error(`Error parsing ${url}:`, error)
      return []
    }
  }

  private parseRssItems(xml: string, out: FeedItem[]): void {
    const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi

    let match
    while ((match = itemRegex.exec(xml)) !== null) {
      const item = rssItem(match[1])
      if (item) out.push(item)
    }
  }

  private parseAtomEntries(xml: string, out: FeedItem[]): void {
    const entryRegex = /<entry[^>]*>([\s\S]*?)<\/entry>/gi
    const titleRegex = /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i
    const atomLinkRegex = /<link[^>]*href=["']([^"']+)["'][^>]*>/i
    const updatedRegex = /<updated[^>]*>([\s\S]*?)<\/updated>/i
    const summaryRegex = /<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i
    const contentRegex = /<content[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content>/i

    let match
    while ((match = entryRegex.exec(xml)) !== null) {
      const content = match[1]
      const titleMatch = content.match(titleRegex)
      const linkMatch = content.match(atomLinkRegex)
      if (!titleMatch || !linkMatch) continue

      const summaryMatch = content.match(summaryRegex) || content.match(contentRegex)
      const summary = summaryMatch ? cleanSummary(summaryMatch[1]) : ''
      const updatedMatch = content.match(updatedRegex)

      out.push({
        title: cleanTitle(titleMatch[1]),
        link: cleanLink(linkMatch[1]),
        summary,
        pubDate: updatedMatch ? cleanDate(updatedMatch[1]) : new Date().toISOString(),
      })
    }
  }
}
