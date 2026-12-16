import { describe, it, expect } from 'vitest'
import { FORMATS, defaultFormat, resolveFormat, type Platform } from './formats'

const PLATFORMS: Platform[] = ['twitter', 'linkedin', 'newsletter']

describe('FORMATS registry', () => {
  it('offers at least two formats for every platform', () => {
    for (const p of PLATFORMS) {
      expect(FORMATS[p].length).toBeGreaterThanOrEqual(2)
    }
  })

  it('uses unique format ids within each platform', () => {
    for (const p of PLATFORMS) {
      const ids = FORMATS[p].map((f) => f.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('gives every format a label, description, intro and brief', () => {
    for (const p of PLATFORMS) {
      for (const f of FORMATS[p]) {
        expect(f.label.length).toBeGreaterThan(0)
        expect(f.description.length).toBeGreaterThan(0)
        expect(f.intro.length).toBeGreaterThan(0)
        expect(f.brief.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('defaultFormat', () => {
  it('returns the first format for the platform', () => {
    for (const p of PLATFORMS) {
      expect(defaultFormat(p)).toBe(FORMATS[p][0])
    }
  })

  it('twitter defaults to a single tweet', () => {
    expect(defaultFormat('twitter').singleTweet).toBe(true)
  })
})

describe('resolveFormat', () => {
  it('resolves a known id', () => {
    expect(resolveFormat('twitter', 'thread').id).toBe('thread')
  })

  it('falls back to the default for an unknown id', () => {
    expect(resolveFormat('linkedin', 'nope')).toBe(defaultFormat('linkedin'))
  })

  it('falls back to the default for an absent id', () => {
    expect(resolveFormat('newsletter', undefined)).toBe(defaultFormat('newsletter'))
    expect(resolveFormat('newsletter', null)).toBe(defaultFormat('newsletter'))
  })
})
