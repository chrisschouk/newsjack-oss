import { describe, expect, it } from 'vitest'
import { shapeLayout } from './post-layout'

const BLOB =
  '5 things the 2028–2032 songwriter rates tell us, and one of them should worry you. 1. Every major service filed. The fight is about how low the rate goes. 2. The spread matters more than the average. The CRB splits the difference. 3. Five years is a long time. A bad call outlives most deals. 4. Publishers and services argue over one pool. Growth in listening is not growth in your cheque. 5. The number that lands will be lower than the pitch.'

describe('shapeLayout', () => {
  it('puts each inline numbered item on its own paragraph', () => {
    const out = shapeLayout(BLOB, 'linkedin', 'listicle')
    const blocks = out.split('\n\n')
    expect(blocks).toHaveLength(6)
    expect(blocks[0]).toMatch(/should worry you\.$/)
    for (let n = 1; n <= 5; n++) expect(blocks[n].startsWith(`${n}. `)).toBe(true)
  })

  it('keeps every word', () => {
    const words = (s: string) => s.split(/\s+/).filter(Boolean)
    expect(words(shapeLayout(BLOB, 'linkedin', 'listicle'))).toEqual(words(BLOB))
  })

  it('does not treat a stray number as a list', () => {
    const text = 'Spotify paid out 1. 5 billion last year and then stopped talking about it.'
    expect(shapeLayout(text, 'linkedin', 'listicle')).toBe(text)
  })

  it('leaves text that already has line breaks alone', () => {
    const text = `Hook line.\n\n${'A sentence that goes on for a bit. '.repeat(15).trim()}`
    expect(shapeLayout(text, 'linkedin', 'story')).toBe(text)
  })

  it('splits a long unbroken narrative into short paragraphs', () => {
    const text = 'This is a sentence with some weight to it. '.repeat(12).trim()
    const out = shapeLayout(text, 'linkedin', 'story')
    expect(out.split('\n\n')).toHaveLength(6)
  })

  it('never touches Twitter', () => {
    expect(shapeLayout(BLOB, 'twitter', 'single')).toBe(BLOB)
  })
})
