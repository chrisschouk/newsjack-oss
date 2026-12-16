import { describe, it, expect } from 'vitest'
import { decodeHTMLEntities, stripHtml, cleanSummary } from './helpers'
import { calculateUrgency, normalisePublicationDate } from '@/lib/engine/policy'

describe('decodeHTMLEntities', () => {
  it('decodes named entities', () => {
    expect(decodeHTMLEntities('Rock &amp; Roll')).toBe('Rock & Roll')
    expect(decodeHTMLEntities('&quot;quoted&quot;')).toBe('"quoted"')
    expect(decodeHTMLEntities('it&apos;s')).toBe("it's")
    expect(decodeHTMLEntities('&lt;tag&gt;')).toBe('<tag>')
  })

  it('decodes &nbsp; to a regular space', () => {
    expect(decodeHTMLEntities('a&nbsp;b')).toBe('a b')
  })

  it('decodes numeric character references', () => {
    expect(decodeHTMLEntities('&#65;&#66;&#67;')).toBe('ABC')
  })

  it('leaves plain text untouched', () => {
    expect(decodeHTMLEntities('nothing to decode')).toBe('nothing to decode')
  })

  it('decodes multiple mixed entities in one string', () => {
    expect(decodeHTMLEntities('A &amp; B &lt; C &#38; D')).toBe('A & B < C & D')
  })
})

describe('cleanSummary', () => {
  it('returns empty string for empty input', () => {
    expect(cleanSummary('')).toBe('')
  })

  it('strips Hacker News boilerplate', () => {
    const raw =
      'Article URL: https://example.com/post Comments URL: https://news.ycombinator.com/item?id=1 Points: 120 # Comments: 45'
    expect(cleanSummary(raw)).toBe('')
  })

  it('removes stray URLs and keeps the prose', () => {
    const out = cleanSummary('Read more at https://example.com today.')
    expect(out).toBe('Read more at today.')
    expect(out).not.toContain('http')
  })

  it('collapses repeated whitespace', () => {
    expect(cleanSummary('too    many\n\nspaces')).toBe('too many spaces')
  })

  it('truncates to 400 characters', () => {
    const out = cleanSummary('x'.repeat(600))
    expect(out.length).toBe(400)
  })

  it('keeps a clean blurb intact', () => {
    expect(cleanSummary('A perfectly normal summary.')).toBe('A perfectly normal summary.')
  })
})

describe('calculateUrgency', () => {
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3600_000).toISOString()

  it('returns critical for stories under 2 hours old', () => {
    expect(calculateUrgency(at(0.5))).toBe('critical')
  })

  it('returns high for 2-6 hours old', () => {
    expect(calculateUrgency(at(4))).toBe('high')
  })

  it('returns medium for 6-24 hours old', () => {
    expect(calculateUrgency(at(12))).toBe('medium')
  })

  it('returns low for older than 24 hours', () => {
    expect(calculateUrgency(at(48))).toBe('low')
  })

  it('treats the 2-hour boundary as high (not critical)', () => {
    expect(calculateUrgency(at(2))).toBe('high')
  })

  it('treats the 24-hour boundary as low (not medium)', () => {
    expect(calculateUrgency(at(24))).toBe('low')
  })

  it('clamps future feed dates to ingestion time', () => {
    const now = Date.parse('2026-09-04T12:00:00.000Z')
    expect(normalisePublicationDate('2099-01-01T00:00:00.000Z', now)).toBe(
      '2026-09-04T12:00:00.000Z'
    )
    expect(calculateUrgency('2099-01-01T00:00:00.000Z', now)).toBe('critical')
  })
})

describe('stripHtml', () => {
  it('removes plain tags', () => {
    expect(stripHtml('<p>Hello <strong>world</strong></p>').replace(/\s+/g, ' ').trim()).toBe(
      'Hello world'
    )
  })

  it('removes markup that arrived entity-encoded', () => {
    // The DJ Mag shape: the feed escapes its HTML, so stripping before decoding
    // is a no-op and decoding afterwards leaks the tags into the blurb.
    const raw = '&lt;div class="clearfix text-formatted field"&gt;Riva Starr link up&lt;/div&gt;'
    const out = stripHtml(raw).replace(/\s+/g, ' ').trim()
    expect(out).toBe('Riva Starr link up')
    expect(out).not.toContain('<div')
    expect(out).not.toContain('clearfix')
  })

  it('removes double-encoded markup', () => {
    const raw = '&amp;lt;p&amp;gt;Nested&amp;lt;/p&amp;gt;'
    expect(stripHtml(raw).replace(/\s+/g, ' ').trim()).toBe('Nested')
  })

  it('drops script and style bodies rather than leaving their source', () => {
    const out = stripHtml('<style>.a{color:red}</style>Real text<script>alert(1)</script>')
    expect(out.replace(/\s+/g, ' ').trim()).toBe('Real text')
  })

  it('drops a tag left dangling by upstream truncation', () => {
    expect(stripHtml('Cut off here <div class="clearfix').trim()).toBe('Cut off here')
  })

  it('leaves plain prose untouched', () => {
    expect(stripHtml('A perfectly normal summary.')).toBe('A perfectly normal summary.')
  })
})

describe('cleanSummary with HTML input', () => {
  it('produces a readable blurb from an entity-encoded feed description', () => {
    const raw =
      '&lt;div class="clearfix text-formatted field field--name-field-standfirst"&gt;The pair link up on a new single.&lt;/div&gt;'
    expect(cleanSummary(raw)).toBe('The pair link up on a new single.')
  })

  it('still truncates to 400 characters after stripping', () => {
    expect(cleanSummary(`<p>${'x'.repeat(600)}</p>`).length).toBe(400)
  })
})
