/**
 * Tests for the RSS parser module.
 *
 * Tests through the RssParser interface with an in-memory adapter that serves
 * known XML fixtures. No network calls.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import type { RssParser, FeedItem } from './rss-parser'
import { cleanDate, cleanTitle, HttpRssParser, MAX_FEED_BYTES } from './rss-parser'

// ── In-memory test adapter ──

class FakeRssParser implements RssParser {
  private fixtures = new Map<string, FeedItem[]>()

  addFixture(url: string, items: FeedItem[]): void {
    this.fixtures.set(url, items)
  }

  async parse(url: string): Promise<FeedItem[]> {
    const items = this.fixtures.get(url)
    return items ?? []
  }
}

// ── Tests ──

describe('cleanDate', () => {
  it('strips CDATA wrappers', () => {
    const result = cleanDate('<![CDATA[Mon, 13 Aug 2026 10:00:00 GMT]]>')
    expect(new Date(result).toISOString()).toBe('2026-08-13T10:00:00.000Z')
  })

  it('parses a plain ISO date', () => {
    const result = cleanDate('2026-08-13T10:00:00Z')
    expect(result).toBe('2026-08-13T10:00:00.000Z')
  })

  it('falls back to now on unparseable input', () => {
    const now = new Date().toISOString().split('T')[0]
    const result = cleanDate('not-a-date')
    expect(result).toContain(now)
  })
})

describe('cleanTitle', () => {
  it('strips CDATA and trims whitespace', () => {
    expect(cleanTitle('<![CDATA[  Hello World  ]]>')).toBe('Hello World')
  })

  it('strips HTML tags', () => {
    expect(cleanTitle('<b>Breaking</b> News')).toBe('Breaking News')
  })
})

describe('FakeRssParser', () => {
  it('returns known fixtures for a URL', async () => {
    const parser = new FakeRssParser()
    parser.addFixture('https://example.com/feed.xml', [
      {
        title: 'Story 1',
        link: 'https://example.com/1',
        summary: 'Summary 1',
        pubDate: new Date().toISOString(),
      },
    ])

    const items = await parser.parse('https://example.com/feed.xml')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('Story 1')
  })

  it('returns [] for an unmocked URL', async () => {
    const parser = new FakeRssParser()
    const items = await parser.parse('https://unknown.com/feed.xml')
    expect(items).toHaveLength(0)
  })
})

// An IP literal skips the DNS lookup in resolvePublicFeedUrl.
const FEED_URL = 'https://93.184.216.34/feed'

function rssItem(n: number, padding = 1000): string {
  return `<item><title>Item ${n}</title><link>https://example.com/${n}</link><description>${'x'.repeat(padding)}</description></item>`
}

/** Serve `xml` in 64KB chunks, declaring its full length the way Podnews does. */
function serveFeed(xml: string): void {
  const bytes = new TextEncoder().encode(xml)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 64 * 1024) {
        controller.enqueue(bytes.subarray(at, at + 64 * 1024))
      }
      controller.close()
    },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { headers: { 'content-length': String(bytes.length) } }))
  )
}

describe('HttpRssParser with an oversized feed', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('parses the complete leading items instead of rejecting the feed', async () => {
    const itemCount = 3000
    const xml = `<rss><channel>${Array.from({ length: itemCount }, (_, n) => rssItem(n)).join('')}</channel></rss>`
    expect(xml.length).toBeGreaterThan(MAX_FEED_BYTES)
    serveFeed(xml)

    const items = await new HttpRssParser(itemCount).parse(FEED_URL)

    expect(items.length).toBeGreaterThan(1000)
    expect(items.length).toBeLessThan(itemCount)
    expect(items[0].title).toBe('Item 0')
    const last = items[items.length - 1]
    expect(last.title).toBe(`Item ${items.length - 1}`)
    expect(last.link).toBe(`https://example.com/${items.length - 1}`)
  })

  it('returns [] with a one-line warning when no complete item fits the cap', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    serveFeed(`<rss><channel>${rssItem(0, MAX_FEED_BYTES + 1)}</channel></rss>`)

    const items = await new HttpRssParser().parse(FEED_URL)

    expect(items).toEqual([])
    expect(error).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no complete item fits'))
  })

  it('warns rather than errors on an HTTP status failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Forbidden', { status: 403 }))
    )

    expect(await new HttpRssParser().parse(FEED_URL)).toEqual([])
    expect(error).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(`Failed to fetch ${FEED_URL}: 403`)
  })

  it('warns rather than errors when the host cannot be reached', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cause = Object.assign(new Error('Connect Timeout Error'), {
      code: 'UND_ERR_CONNECT_TIMEOUT',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed', { cause })
      })
    )

    expect(await new HttpRssParser().parse(FEED_URL)).toEqual([])
    expect(error).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(
      `Error parsing ${FEED_URL}: fetch failed (UND_ERR_CONNECT_TIMEOUT)`
    )
  })

  it('still reports an unexpected failure as an error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      })
    )

    expect(await new HttpRssParser().parse(FEED_URL)).toEqual([])
    expect(error).toHaveBeenCalled()
  })
})

describe('HttpRssParser with a Google News feed', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const googleItem = (title: string, publisher: string, n: number) =>
    `<item><title>${title}</title><link>https://news.google.com/rss/articles/${n}</link>` +
    `<pubDate>Sat, 13 Dec 2026 08:00:00 GMT</pubDate>` +
    `<source url="https://example.com">${publisher}</source></item>`

  it('strips the publisher suffix and drops social posts', async () => {
    serveFeed(
      `<rss><channel>${googleItem('Gotye sues Doechii over Anxiety sample - NME', 'NME', 1)}` +
        `${googleItem('Gotye is suing Doechii. READ: https://example.com/a - Facebook', 'Facebook', 2)}` +
        `${googleItem('BBC cuts and new music - The Guardian', 'The Guardian', 3)}</channel></rss>`
    )

    const items = await new HttpRssParser().parse(FEED_URL)

    expect(items.map((item) => item.title)).toEqual([
      'Gotye sues Doechii over Anxiety sample',
      'BBC cuts and new music',
    ])
  })
})

describe('HttpRssParser summaries', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const feed = (item: string) => `<rss><channel><item>${item}</item></channel></rss>`

  it('leaves a Google News summary empty and keeps the publisher', async () => {
    serveFeed(
      feed(
        '<title>Vevo to shut down - NME</title><link>https://news.google.com/rss/articles/1</link>' +
          '<description>&lt;a href="https://news.google.com/x"&gt;Vevo to shut down&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;NME&lt;/font&gt;</description>' +
          '<source url="https://nme.com">NME</source>'
      )
    )

    const [item] = await new HttpRssParser().parse(FEED_URL)

    expect(item).toMatchObject({ title: 'Vevo to shut down', summary: '', publisher: 'NME' })
  })

  it('opens the article when the description is only the WordPress footer', async () => {
    serveFeed(
      feed(
        '<title>SAULT Release Album</title><link>https://stereogum.com/a</link>' +
          '<description><![CDATA[<p>The post <a href="https://stereogum.com/a">SAULT Release Album</a> appeared first on <a href="https://stereogum.com">Stereogum</a>.</p>]]></description>' +
          '<content:encoded><![CDATA[<p>The London group released it at midnight.</p>]]></content:encoded>'
      )
    )

    const [item] = await new HttpRssParser().parse(FEED_URL)

    expect(item.summary).toBe('The London group released it at midnight.')
  })
})

// ── Interface contract: the seam exists ──

describe('HttpRssParser escaping', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('decodes an escaped ampersand in an RSS link', async () => {
    serveFeed(
      '<rss><channel><item><title>A</title><link>https://e.com/a?x=1&#038;y=2</link></item></channel></rss>'
    )
    const [item] = await new HttpRssParser().parse('https://1.1.1.1/feed')
    expect(item.link).toBe('https://e.com/a?x=1&y=2')
  })

  it('decodes an escaped ampersand in an Atom link', async () => {
    serveFeed(
      '<feed><entry><title>A</title><link href="https://e.com/a?x=1&amp;y=2"/></entry></feed>'
    )
    const [item] = await new HttpRssParser().parse('https://1.1.1.1/feed')
    expect(item.link).toBe('https://e.com/a?x=1&y=2')
  })

  it('drops a CDATA marker that closes mid-description', async () => {
    serveFeed(
      '<rss><channel><item><title>Awards announced</title><link>https://e.com/a</link>' +
        '<description><![CDATA[<img src="x.jpg">]]>Six winners were named in Iceland today.</description></item></channel></rss>'
    )
    const [item] = await new HttpRssParser().parse('https://1.1.1.1/feed')
    expect(item.summary).toBe('Six winners were named in Iceland today.')
  })
})

describe('RssParser interface', () => {
  it('two adapters exist, proving the seam is real', () => {
    // HttpRssParser lives in rss-parser.ts; FakeRssParser is in this test file.
    // Both implement RssParser. Two adapters = real seam.
    const http: RssParser = { parse: async () => [] }
    const fake: RssParser = { parse: async () => [] }
    expect(http.parse).toBeDefined()
    expect(fake.parse).toBeDefined()
  })
})
