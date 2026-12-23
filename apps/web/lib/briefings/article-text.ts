/**
 * Fetch the readable text of a news article so the briefing's lead draft can be
 * written from the story itself rather than from the model's training data.
 *
 * The briefing's stories are, by construction, newer than any model's cutoff, so
 * an ungrounded draft is the model guessing at what a headline implies. This is
 * the provider-agnostic replacement for the Anthropic server-side web_fetch tool
 * that did the same job until 1 September 2026: we do the fetching, the text
 * goes in the prompt, and any model on the OpenRouter chain can use it.
 *
 * Two properties the caller depends on:
 *
 *   - It never throws. Every failure is a status, because a briefing that does
 *     not publish is worse than a briefing whose lead draft is ungrounded.
 *   - `text` is empty for every status other than 'fetched', so a caller cannot
 *     accidentally ground on a paywall notice or an error page.
 *
 * The tag stripping and entity decoding are the feed sanitiser's
 * (`lib/summary.ts`), which already handles the double-encoded markup real
 * publishers serve. The URL safety check is the scan engine's
 * (`lib/engine/feed-url.ts`): its messages say "feed", but article URLs arrive
 * from the same feeds and carry the same server-side request forgery risk, so
 * the guard is the right one rather than a second copy of it.
 */

import { cleanSummary, stripHtml } from '@/lib/summary'
import { resolvePublicFeedUrl } from '@/lib/engine/feed-url'

/** Why an article is or is not available to ground on. */
export type ArticleTextStatus =
  /** Readable text was extracted. */
  | 'fetched'
  /** Refused before or by the request: unsafe URL, a non-2xx, non-HTML, or a network failure. */
  | 'blocked'
  /** The request passed the time bound without finishing. */
  | 'timeout'
  /** The response arrived with no body at all. */
  | 'empty'
  /** Markup arrived but too little prose came out of it to be worth grounding on. */
  | 'unparseable'

export type ArticleText = {
  /** The extracted prose, or '' for every status other than 'fetched'. */
  text: string
  status: ArticleTextStatus
  /** The publisher's own one-line description of the page, when it gives one. */
  description?: string
}

/** Seams for tests: a stub fetch and a stub URL check, both real in production. */
export type ArticleFetchDeps = {
  fetchImpl?: typeof fetch
  resolveUrl?: (url: string) => Promise<string>
}

/** How long a publisher gets to answer before we publish without their text. */
export const ARTICLE_FETCH_TIMEOUT_MS = 10_000

/** Hard cap on bytes read off the wire, whatever the page claims to be. */
export const MAX_ARTICLE_BYTES = 2 * 1024 * 1024

/** Hard cap on the text handed to the model. Roughly 1,500 tokens. */
export const MAX_ARTICLE_CHARS = 6_000

/**
 * Below this, what came back is a cookie wall, a paywall stub or a JavaScript
 * shell rather than an article. Grounding on that is worse than not grounding:
 * it invites the model to write about the consent banner.
 */
const MIN_ARTICLE_CHARS = 200

/**
 * Elements whose text is never article prose. Dropped whole, bodies included,
 * before the content region is chosen, so a `</article>` inside a script string
 * cannot truncate the region and a navigation menu cannot become the story.
 */
const NON_CONTENT_ELEMENTS =
  /<(script|style|noscript|svg|template|nav|header|footer|aside|form|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi

/** Content containers in descending order of how much they narrow the page. */
const CONTENT_TAGS = ['article', 'main', 'body'] as const

/**
 * Named entities the feed sanitiser does not decode. Feed summaries are short
 * and rarely reach for them; a full article is punctuated prose and reaches for
 * them constantly, so `&pound;40m` and `it&rsquo;s` would otherwise arrive at
 * the model as literal source.
 *
 * The dashes deliberately become hyphens. This text is here to carry facts, and
 * feeding em dashes to a model already inclined to write them works against the
 * anti-slop gate that has to take them out again.
 */
const NAMED_ENTITIES: Record<string, string> = {
  pound: '£',
  euro: '€',
  cent: '¢',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  times: '×',
  middot: '·',
  bull: '•',
  hellip: '…',
  mdash: '-',
  ndash: '-',
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  laquo: '"',
  raquo: '"',
  eacute: 'é',
  egrave: 'è',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  ccedil: 'ç',
  ntilde: 'ñ',
}

/**
 * Decode the typographic entities left over after the shared stripper has run.
 * It runs afterwards on purpose: the stripper unwraps double encoding in a
 * loop, so `&amp;pound;` is only a literal `&pound;` once it has finished.
 *
 * Nothing here can produce a tag. The named table holds no angle brackets, and
 * the numeric branch refuses the code points for `<` and `>`, so text that has
 * been stripped stays stripped.
 */
function decodeTypography(text: string): string {
  return text
    .replace(/&([a-z]+);/gi, (whole, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex: string) => fromCodePoint(parseInt(hex, 16), whole))
    .replace(/&#(\d+);/g, (whole, decimal: string) => fromCodePoint(Number(decimal), whole))
}

function fromCodePoint(code: number, fallback: string): string {
  if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return fallback
  if (code === 0x3c || code === 0x3e) return fallback
  return String.fromCodePoint(code)
}

function unavailable(status: ArticleTextStatus): ArticleText {
  return { text: '', status }
}

/** The longest body of the named element, or null when the page has none. */
function longestBlock(html: string, tag: string): string | null {
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi')
  let best: string | null = null
  for (const match of html.matchAll(pattern)) {
    if (best === null || match[1].length > best.length) best = match[1]
  }
  return best
}

/**
 * Narrow to the part of the page that holds the story. The longest match wins
 * because a comment thread or a related-stories rail is also an `<article>`,
 * and the story is reliably the biggest of them.
 */
function pickContentRegion(html: string): string {
  for (const tag of CONTENT_TAGS) {
    const block = longestBlock(html, tag)
    if (block) return block
  }
  return html
}

/** Cut to the character cap, backing up to a word boundary when one is near. */
function capText(text: string): string {
  if (text.length <= MAX_ARTICLE_CHARS) return text
  const cut = text.slice(0, MAX_ARTICLE_CHARS)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > MAX_ARTICLE_CHARS - 200 ? cut.slice(0, lastSpace) : cut).trim()
}

/** Turn a page of HTML into the prose a model can read. Pure, so it is testable. */
export function extractArticleText(html: string): string {
  const withoutFurniture = html.replace(NON_CONTENT_ELEMENTS, ' ')
  const region = pickContentRegion(withoutFurniture)
  const prose = decodeTypography(stripHtml(region))
  return capText(prose.replace(/\s+/g, ' ').trim())
}

const META_TAG = /<meta\b[^>]*>/gi
const DESCRIPTION_KEY = /\b(?:property|name)\s*=\s*["'](?:og:)?description["']/i
const CONTENT_ATTRIBUTE = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i

/** The description a publisher writes for link previews, or undefined. */
export function extractDescription(html: string): string | undefined {
  const tag = html.match(META_TAG)?.find((meta) => DESCRIPTION_KEY.test(meta))
  const content = tag?.match(CONTENT_ATTRIBUTE)
  if (!content) return undefined
  return decodeTypography(cleanSummary(content[1] ?? content[2])) || undefined
}

/** Only HTML is worth parsing; a missing header is treated as a page, not a file. */
function isHtmlResponse(response: Response): boolean {
  const type = response.headers.get('content-type')
  return !type || type.toLowerCase().includes('html')
}

/** A time bound that elapsed reads as a timeout; everything else is blocked. */
function classifyFetchFailure(error: unknown): ArticleTextStatus {
  const name = error instanceof Error ? error.name : ''
  return name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'blocked'
}

/** Read the body, stopping at the byte cap rather than trusting content-length. */
async function readCappedBody(response: Response): Promise<string> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  while (bytes < MAX_ARTICLE_BYTES) {
    const chunk = await reader.read()
    if (chunk.done) break
    bytes += chunk.value.byteLength
    text += decoder.decode(chunk.value, { stream: true })
  }
  await reader.cancel()
  return text + decoder.decode()
}

/**
 * Fetch one article and return its readable text. Never throws: a caller that
 * cannot ground should carry on without grounding.
 */
export async function fetchArticleText(
  url: string,
  deps: ArticleFetchDeps = {}
): Promise<ArticleText> {
  const doFetch = deps.fetchImpl ?? fetch
  const resolveUrl = deps.resolveUrl ?? resolvePublicFeedUrl

  try {
    const safeUrl = await resolveUrl(url)
    const response = await doFetch(safeUrl, {
      headers: { 'User-Agent': 'NewsJack/1.0', Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(ARTICLE_FETCH_TIMEOUT_MS),
    })
    if (!response.ok || !isHtmlResponse(response)) return unavailable('blocked')

    const html = await readCappedBody(response)
    if (!html.trim()) return unavailable('empty')

    const text = extractArticleText(html)
    if (text.length < MIN_ARTICLE_CHARS) return unavailable('unparseable')
    return { text, status: 'fetched', description: extractDescription(html) }
  } catch (error) {
    return unavailable(classifyFetchFailure(error))
  }
}
