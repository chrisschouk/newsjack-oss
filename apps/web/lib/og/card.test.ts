import { describe, expect, it } from 'vitest'
import { OG_SIZE, cardSubtitle } from './card'

describe('Open Graph card helpers', () => {
  it('is the size every social scraper expects', () => {
    expect(OG_SIZE).toEqual({ width: 1200, height: 630 })
  })

  it('leaves a short description alone and collapses whitespace', () => {
    expect(cardSubtitle('  Five stories,\n scored.  ')).toBe('Five stories, scored.')
  })

  it('cuts a long description at a word and marks the cut', () => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
    const cut = cardSubtitle(long)
    expect(cut.length).toBeLessThanOrEqual(151)
    expect(cut.endsWith('…')).toBe(true)
    const kept = cut.slice(0, -1)
    expect(long.startsWith(kept)).toBe(true)
    // The cut lands on a word boundary: the next character in the source is a space.
    expect(long[kept.length]).toBe(' ')
  })
})
