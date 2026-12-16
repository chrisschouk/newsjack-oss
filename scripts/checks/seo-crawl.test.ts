import { describe, expect, it } from 'vitest'
import { duplicateFaults, pageFaults, readPage } from './seo-crawl.mjs'

const html = (extra = '', body = '<h1>One</h1>') =>
  `<html><head><title>Pricing | NewsJack</title><meta name="description" content="Plans"/><link rel="canonical" href="https://newsjack.cc/pricing"/>${extra}</head><body>${body}</body></html>`

describe('seo-crawl', () => {
  it('passes a page with head metadata, a self canonical and one h1', () => {
    const page = readPage(html())
    expect(pageFaults('https://newsjack.cc/pricing', 200, new Headers(), page)).toEqual([])
  })

  it('flags metadata streamed into the body, the /alternatives fault of 8 November 2026', () => {
    const page = readPage(
      '<html><head></head><body><title>x</title><link rel="canonical" href="https://newsjack.cc/a"/><h1>a</h1></body></html>'
    )
    const faults = pageFaults('https://newsjack.cc/a', 200, new Headers(), page)
    expect(faults.join('\n')).toMatch(/no <title> in the head/)
    expect(faults.join('\n')).toMatch(/no canonical in the head/)
  })

  it('flags noindex, a foreign canonical and a second h1', () => {
    const page = readPage(
      html('<meta name="robots" content="noindex, follow"/>', '<h1>a</h1><h1>b</h1>')
    )
    const faults = pageFaults('https://newsjack.cc/other', 200, new Headers(), page)
    expect(faults).toHaveLength(3)
  })

  it('flags titles two pages share', () => {
    const page = readPage(html())
    expect(
      duplicateFaults([
        ['a', page],
        ['b', page],
      ])
    ).toHaveLength(2)
  })
})
