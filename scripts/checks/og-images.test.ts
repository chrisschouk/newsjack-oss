import { describe, expect, it, vi } from 'vitest'
import {
  checkPage,
  latestBriefingPath,
  meta,
  newsArticlesOf,
  ogImageOf,
  run,
  // @ts-expect-error -- plain .mjs probe, no type declarations
} from './og-images.mjs'

const withImage = `<html><head><title>x</title><meta property="og:image" content="https://newsjack.cc/pricing/opengraph-image?abc&amp;v=1"/></head><body></body></html>`
const withoutImage = `<html><head><title>x</title><meta property="og:title" content="x"/></head><body><meta property="og:image" content="/late"/></body></html>`
const article = (extra: string) =>
  `<html><head><meta property="og:image" content="/briefings/2026-09-05/opengraph-image"/></head><body><script type="application/ld+json">{"@type":"NewsArticle","headline":"h"${extra}}</script></body></html>`

type Reply = { status?: number; type?: string; body?: string }

/** A fetch that answers by exact URL, image/png for anything under /opengraph-image or /favicon.svg. */
function stubSite(pages: Record<string, Reply>) {
  return vi.fn(async (url: string) => {
    const path = new URL(url).pathname
    const reply = pages[path] ?? pages[url]
    if (!reply && (path.endsWith('/opengraph-image') || path === '/favicon.svg')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'image/png' }),
        text: async () => '',
      }
    }
    if (!reply)
      return {
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '',
      }
    const status = reply.status ?? 200
    return {
      ok: status < 400,
      status,
      headers: new Headers({ 'content-type': reply.type ?? 'text/html' }),
      text: async () => reply.body ?? '',
    }
  })
}

describe('og-images probe', () => {
  it('asks a question and is slow, because it asks production twenty times', () => {
    expect(meta.id).toBe('og-images')
    expect(meta.cost).toBe('slow')
    expect(meta.question).toMatch(/\?$/)
  })

  it('reads og:image from the head only, since Next streams a browser’s metadata into the body', () => {
    expect(ogImageOf(withImage)).toBe('https://newsjack.cc/pricing/opengraph-image?abc&v=1')
    expect(ogImageOf(withoutImage)).toBeNull()
  })

  it('parses NewsArticle blocks and ignores the rest', () => {
    const html = `${article('')}<script type="application/ld+json">{"@type":"WebSite"}</script><script type="application/ld+json">not json</script>`
    expect(newsArticlesOf(html)).toHaveLength(1)
  })

  it('picks the newest dated briefing a page links', () => {
    const xml = `<loc>https://newsjack.cc/briefings/2026-09-01</loc><loc>https://newsjack.cc/briefings/2026-09-05</loc><loc>https://newsjack.cc/briefings/2026-08-30</loc>`
    expect(latestBriefingPath(xml)).toBe('/briefings/2026-09-05')
    expect(latestBriefingPath('<loc>https://newsjack.cc/</loc>')).toBeNull()
  })

  it('reports a page with no image, and a page whose image does not resolve', async () => {
    const fetchMock = stubSite({
      '/pricing': { body: withoutImage },
      '/roast': {
        body: `<html><head><meta property="og:image" content="https://newsjack.cc/og.png"/></head></html>`,
      },
      '/og.png': { status: 404 },
    })
    expect(await checkPage('/pricing', fetchMock)).toEqual(['/pricing: no og:image in the head'])
    const roast = await checkPage('/roast', fetchMock)
    expect(roast).toHaveLength(1)
    expect(roast[0]).toMatch(/^\/roast: og:image does not resolve \(404 text\/html\)/)
  })

  it('holds a NewsArticle to an image and a logo that resolves', async () => {
    const fetchMock = stubSite({
      '/briefings/2026-09-05': {
        body: article(',"publisher":{"logo":{"url":"https://newsjack.cc/og.png"}}'),
      },
      '/briefings/2026-09-06': {
        body: article(
          ',"image":["https://newsjack.cc/briefings/2026-09-06/opengraph-image"],"publisher":{"logo":{"url":"https://newsjack.cc/favicon.svg"}}'
        ),
      },
      '/og.png': { status: 404 },
    })
    expect(await checkPage('/briefings/2026-09-05', fetchMock)).toEqual([
      '/briefings/2026-09-05: NewsArticle has no image',
      '/briefings/2026-09-05: NewsArticle logo does not resolve (404 text/html): https://newsjack.cc/og.png',
    ])
    expect(await checkPage('/briefings/2026-09-06', fetchMock)).toEqual([])
  })

  it('fetches as a social scraper, which is what og:image is for and what Next blocks for', async () => {
    const fetchMock = stubSite({ '/pricing': { body: withImage } })
    await checkPage('/pricing', fetchMock)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>)['User-Agent']).toMatch(/facebookexternalhit/)
  })

  it('is ok only when every template and the newest briefing pass', async () => {
    const pages: Record<string, Reply> = {
      '/briefings/2026-09-05': {
        body: article(
          ',"image":["/briefings/2026-09-05/opengraph-image"],"publisher":{"logo":{"url":"/favicon.svg"}}'
        ),
      },
    }
    for (const path of [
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
    ]) {
      pages[path] = { body: withImage.replace('/pricing/', `${path === '/' ? '' : path}/`) }
    }
    pages['/briefings'].body += '<a href="/briefings/2026-09-05">5 September</a>'

    const clean = await run({ fetchImpl: stubSite(pages) })
    expect(clean.ok).toBe(true)
    expect(clean.summary).toMatch(/14 page templates/)

    pages['/roast'] = { body: withoutImage }
    const broken = await run({ fetchImpl: stubSite(pages) })
    expect(broken.ok).toBe(false)
    expect(broken.detail).toEqual(['/roast: no og:image in the head'])
  })
})
