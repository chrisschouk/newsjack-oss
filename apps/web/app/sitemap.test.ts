import { describe, expect, it } from 'vitest'
import sitemap from './sitemap'

describe('sitemap', () => {
  const urls = sitemap().map((entry) => entry.url)

  it('lists each URL once, on the apex https origin, without a trailing slash', () => {
    expect(new Set(urls).size).toBe(urls.length)
    for (const url of urls) {
      expect(url.startsWith('https://newsjack.cc')).toBe(true)
      expect(url.endsWith('/')).toBe(false)
    }
  })

  it('leaves out the noindexed dated briefings and every private route', () => {
    expect(urls.some((url) => /\/briefings\/\d{4}-\d{2}-\d{2}$/.test(url))).toBe(false)
    for (const prefix of ['/dashboard', '/api', '/auth', '/welcome', '/signin', '/signup', '/lp']) {
      expect(urls.some((url) => url.startsWith(`https://newsjack.cc${prefix}`))).toBe(false)
    }
  })

  it('includes the pages added for search on 8 November 2026', () => {
    expect(urls).toContain('https://newsjack.cc/about')
    expect(urls).toContain('https://newsjack.cc/newsjacking/examples')
  })
})
