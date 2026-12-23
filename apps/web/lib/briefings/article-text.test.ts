/**
 * The article fetcher behind the briefing's lead draft.
 *
 * Two halves, tested separately: the pure extraction (does a real page turn
 * into prose a model can use) and the fetch around it (does every failure end
 * as a status rather than an exception, since the briefing must publish either
 * way).
 */

import { describe, it, expect, vi } from 'vitest'
import {
  extractArticleText,
  extractDescription,
  fetchArticleText,
  MAX_ARTICLE_CHARS,
  type ArticleFetchDeps,
} from './article-text'

/** A page with everything that should be dropped and one paragraph that should not. */
const PAGE = `<!doctype html>
<html>
  <head>
    <title>Ignore me</title>
    <style>.headline { color: red }</style>
    <script>var trackers = "</article>"; console.log("tracking")</script>
  </head>
  <body>
    <nav><a href="/">Home</a><a href="/charts">Charts</a></nav>
    <header>Subscribe for &pound;5 a month</header>
    <article>
      <h1>Label buys back its catalogue</h1>
      <p>The deal closed on Friday for &amp;pound;40m, the label&#39;s largest.</p>
      <p>The catalogue runs to three decades of recordings and had been licensed out
      since 2019, when the label sold it to fund a distribution deal it later unwound.
      Its founder called the buy-back &ldquo;the only ending that made sense&rdquo; and
      said the masters were never meant to leave in the first place.</p>
      <p>Terms beyond the headline figure were not disclosed&hellip;</p>
    </article>
    <aside>Related: five more stories</aside>
    <footer>Copyright 2026</footer>
  </body>
</html>`

/** Build the stub deps for a given response, with the URL check passed through. */
function withResponse(response: Response | Promise<never>): ArticleFetchDeps {
  return {
    fetchImpl: vi.fn().mockReturnValue(Promise.resolve(response)) as unknown as typeof fetch,
    resolveUrl: async (url: string) => url,
  }
}

function html(body: string, init: ResponseInit = {}): Response {
  return new Response(body, { headers: { 'content-type': 'text/html' }, ...init })
}

/** Long enough to clear the minimum that separates an article from a cookie wall. */
function longBody(): string {
  return `<article><p>${'The label confirmed the deal on Friday. '.repeat(20)}</p></article>`
}

describe('extractArticleText', () => {
  it('keeps the article body and drops scripts, styles, nav, header, aside and footer', () => {
    const text = extractArticleText(PAGE)
    expect(text).toContain('Label buys back its catalogue')
    expect(text).toContain('The deal closed on Friday')
    expect(text).not.toContain('console.log')
    expect(text).not.toContain('color: red')
    expect(text).not.toContain('Charts')
    expect(text).not.toContain('Subscribe')
    expect(text).not.toContain('Related: five more stories')
    expect(text).not.toContain('Copyright 2026')
  })

  it('decodes entities, including the double-encoded and named ones publishers serve', () => {
    const text = extractArticleText(PAGE)
    expect(text).toContain("label's largest")
    expect(text).toContain('£40m')
    expect(text).toContain('"the only ending that made sense"')
    expect(text).toContain('disclosed…')
    // Nothing reaches the model still spelled as an entity.
    expect(text).not.toContain('&')
  })

  it('does not let escaped markup return as text', () => {
    // The shared stripper decodes before it strips, on purpose, so an escaped
    // `&lt;yet&gt;` becomes a tag on the next round and goes with the markup.
    // Prose loses a rare literal angle bracket and the model never sees a tag.
    expect(extractArticleText('<body><p>Terms were not disclosed &lt;yet&gt;.</p></body>')).toBe(
      'Terms were not disclosed .'
    )
  })

  it('collapses whitespace to single spaces', () => {
    expect(extractArticleText(PAGE)).not.toMatch(/\s{2}|\n/)
  })

  it('falls back to main, then body, then the whole document', () => {
    expect(extractArticleText('<body><main><p>Main copy here</p></main></body>')).toBe(
      'Main copy here'
    )
    expect(extractArticleText('<body><p>Body copy here</p></body>')).toBe('Body copy here')
    expect(extractArticleText('<p>Loose copy here</p>')).toBe('Loose copy here')
  })

  it('prefers the longest article when a page has several', () => {
    const page = `<body>
      <article><p>A reader comment.</p></article>
      <article><p>${'The story itself runs on. '.repeat(10)}</p></article>
    </body>`
    const text = extractArticleText(page)
    expect(text).toContain('The story itself runs on.')
    expect(text).not.toContain('A reader comment.')
  })

  it('caps at the character limit on a word boundary', () => {
    const text = extractArticleText(`<article><p>${'word '.repeat(4000)}</p></article>`)
    expect(text.length).toBeLessThanOrEqual(MAX_ARTICLE_CHARS)
    expect(text.length).toBeGreaterThan(MAX_ARTICLE_CHARS - 200)
    expect(text.endsWith('word')).toBe(true)
  })
})

describe('fetchArticleText', () => {
  it('returns the extracted text with status fetched', async () => {
    const result = await fetchArticleText('https://example.com/story', withResponse(html(PAGE)))
    expect(result.status).toBe('fetched')
    expect(result.text).toContain('Label buys back its catalogue')
  })

  it('sends the request to the URL the safety check returned', async () => {
    const deps = withResponse(html(longBody()))
    await fetchArticleText('https://example.com/story#section', {
      ...deps,
      resolveUrl: async () => 'https://example.com/story',
    })
    expect(deps.fetchImpl).toHaveBeenCalledWith('https://example.com/story', expect.anything())
  })

  it('reports blocked when the URL fails the safety check', async () => {
    const result = await fetchArticleText('http://127.0.0.1/story', {
      fetchImpl: vi.fn() as unknown as typeof fetch,
      resolveUrl: async () => {
        throw new Error('Feed URL must use a public address.')
      },
    })
    expect(result).toEqual({ text: '', status: 'blocked' })
  })

  it('reports blocked on a non-2xx response', async () => {
    const result = await fetchArticleText(
      'https://example.com/story',
      withResponse(html('<article>gone</article>', { status: 404 }))
    )
    expect(result).toEqual({ text: '', status: 'blocked' })
  })

  it('reports blocked when the response is not HTML', async () => {
    const response = new Response(longBody(), { headers: { 'content-type': 'application/pdf' } })
    const result = await fetchArticleText('https://example.com/story', withResponse(response))
    expect(result).toEqual({ text: '', status: 'blocked' })
  })

  it('reports blocked when the network call fails', async () => {
    const result = await fetchArticleText('https://example.com/story', {
      fetchImpl: vi
        .fn()
        .mockRejectedValue(new TypeError('fetch failed')) as unknown as typeof fetch,
      resolveUrl: async (url: string) => url,
    })
    expect(result).toEqual({ text: '', status: 'blocked' })
  })

  it('reports timeout when the time bound elapses', async () => {
    const timeout = new Error('The operation was aborted due to timeout')
    timeout.name = 'TimeoutError'
    const result = await fetchArticleText('https://example.com/story', {
      fetchImpl: vi.fn().mockRejectedValue(timeout) as unknown as typeof fetch,
      resolveUrl: async (url: string) => url,
    })
    expect(result).toEqual({ text: '', status: 'timeout' })
  })

  it('reports empty when the response has no body', async () => {
    const result = await fetchArticleText('https://example.com/story', withResponse(html('')))
    expect(result).toEqual({ text: '', status: 'empty' })
  })

  it('reports unparseable when a paywall stub yields too little prose', async () => {
    const wall = '<body><nav>Home</nav><div>Subscribe to read this article.</div></body>'
    const result = await fetchArticleText('https://example.com/story', withResponse(html(wall)))
    expect(result).toEqual({ text: '', status: 'unparseable' })
  })
})

describe('extractDescription', () => {
  it('reads the link preview description whichever way round its attributes are', () => {
    expect(
      extractDescription(`<meta property="og:description" content="It&#8217;s out now.">`)
    ).toBe('It’s out now.')
    expect(extractDescription(`<meta content='Out now.' name='description' />`)).toBe('Out now.')
  })

  it('is undefined when the page gives none', () => {
    expect(
      extractDescription('<meta name="viewport" content="width=device-width">')
    ).toBeUndefined()
    expect(extractDescription('<meta name="description" content="">')).toBeUndefined()
  })
})
