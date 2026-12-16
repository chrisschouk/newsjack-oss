import { describe, expect, it } from 'vitest'
import { buildLlmsTxt } from './llms-txt'
import { FEED_COUNT } from './public-facts'

describe('buildLlmsTxt', () => {
  const text = buildLlmsTxt(
    { storiesLast24h: 352, sourcesLast24h: 41, measuredAt: '2026-11-06T21:00:00.000Z' },
    21
  )

  it('lists the converting pages before anything else', () => {
    const roast = text.indexOf('/roast')
    expect(roast).toBeGreaterThan(0)
    expect(roast).toBeLessThan(text.indexOf('## Facts'))
    expect(text.indexOf('/briefings')).toBeLessThan(text.indexOf('## Facts'))
  })

  it('prints counted figures and every price', () => {
    expect(text).toContain(`Reads ${FEED_COUNT} RSS feeds`)
    expect(text).toContain('352 distinct stories from 41 sources')
    for (const price of ['£9/month', '£29/month', '£79/month']) expect(text).toContain(price)
    expect(text).toContain('21 tools')
  })

  it('links the free skills pack', () => {
    expect(text).toContain('https://github.com/chrisschouk/NewsJack-skills')
  })

  it('leaves out the live line rather than guessing when stats are unavailable', () => {
    expect(buildLlmsTxt(null, 21)).not.toContain('distinct stories')
  })

  it('keeps to the house style', () => {
    expect(text).not.toMatch(/—/)
  })
})
