/**
 * Tests for the grounding checker.
 *
 * This module has run on every generation since it was added and had no tests
 * at all, which is a poor position for the one thing standing between an
 * invented statistic and a post going out under a user's own name.
 *
 * The detectors are deliberately noisy in one direction: a false positive costs
 * a log line, a false negative costs the user their credibility. So the cases
 * below check both that fabrications are caught and that ordinary copy built
 * from the source does not trip them, because a check everyone switches off
 * protects nobody.
 */

import { describe, it, expect } from 'vitest'
import { checkGrounding, describeViolations, type Violation } from './grounding'

const sources = [
  'Spotify cuts its podcast team',
  'Spotify has cut around 200 roles from its podcast division, a week after citing podcast growth. Music Business Worldwide reported the figure. Read more at https://example.com/spotify-cuts or email press@example.com.',
]

const kinds = (v: Violation[]) => v.map((x) => x.kind)
const values = (v: Violation[]) => v.map((x) => x.value)

describe('a post built only from the source', () => {
  it('passes', () => {
    const report = checkGrounding(
      'Spotify cut around 200 roles from its podcast division.',
      sources
    )
    expect(report.ok).toBe(true)
    expect(report.violations).toEqual([])
  })

  it('passes on empty output', () => {
    expect(checkGrounding('', sources).ok).toBe(true)
  })
})

describe('quotes', () => {
  it('catches an invented quotation', () => {
    const report = checkGrounding('"We are doubling down on video," the company said.', sources)
    expect(kinds(report.violations)).toContain('quote')
  })

  it('accepts a quotation lifted from the source', () => {
    const report = checkGrounding('It said "podcast growth" a week earlier.', sources, {
      skipProperNouns: true,
    })
    expect(kinds(report.violations)).not.toContain('quote')
  })

  it('reads curly quotes the same as straight ones', () => {
    const report = checkGrounding('“We are doubling down”, they said.', sources)
    expect(kinds(report.violations)).toContain('quote')
  })

  it('catches a single-quoted title of one capitalised word', () => {
    const report = checkGrounding("The track 'Silhouettes' is out now.", sources)
    expect(values(report.violations)).toContain('Silhouettes')
  })

  it('reads a span between two contractions as a quotation, which is a known false positive', () => {
    // "isn't a restructure, it's" reads to the single-quote rule as a quoted
    // phrase. Pinned rather than fixed: this check only writes a log line, and
    // tightening the pattern risks missing real invented titles. Worth knowing
    // about before anyone treats a grounding warning as proof of fabrication.
    const report = checkGrounding("Spotify isn't restructuring, it's retreating.", sources, {
      skipProperNouns: true,
    })
    expect(kinds(report.violations)).toContain('quote')
  })

  it('does not read an ordinary possessive as a quotation', () => {
    const report = checkGrounding("The artist's team said nothing.", sources, {
      skipProperNouns: true,
    })
    expect(kinds(report.violations)).not.toContain('quote')
  })
})

describe('urls and emails', () => {
  it('catches a link that is not in the source', () => {
    const report = checkGrounding('Read it at https://invented.example.org/story', sources)
    expect(kinds(report.violations)).toContain('url')
  })

  it('accepts the source article link', () => {
    const report = checkGrounding('Read it at https://example.com/spotify-cuts', sources)
    expect(kinds(report.violations)).not.toContain('url')
  })

  it('ignores a full stop that ends the sentence rather than the link', () => {
    const report = checkGrounding('Read it at https://example.com/spotify-cuts.', sources)
    expect(kinds(report.violations)).not.toContain('url')
  })

  it('catches an invented contact address', () => {
    const report = checkGrounding('Pitch to editor@madeup.example.com today.', sources)
    expect(kinds(report.violations)).toContain('email')
  })

  it('accepts the address given in the source', () => {
    const report = checkGrounding('Pitch to press@example.com today.', sources)
    expect(kinds(report.violations)).not.toContain('email')
  })
})

describe('numbers', () => {
  it('catches a fabricated statistic', () => {
    const report = checkGrounding('Some 4,500 roles went in the restructure.', sources)
    expect(kinds(report.violations)).toContain('number')
  })

  it('accepts a figure that appears in the source', () => {
    const report = checkGrounding('Around 200 roles went.', sources)
    expect(kinds(report.violations)).not.toContain('number')
  })

  it('matches across thousands separators, so 1,200 counts as 1200', () => {
    const report = checkGrounding('That is £1,200 a year.', ['The fee is £1200 a year.'])
    expect(kinds(report.violations)).not.toContain('number')
  })

  it('catches an invented percentage', () => {
    expect(kinds(checkGrounding('Revenue fell 38%.', sources).violations)).toContain('number')
  })

  it('catches an invented year', () => {
    expect(kinds(checkGrounding('This started back in 2019.', sources).violations)).toContain(
      'number'
    )
  })

  it('leaves small bare integers alone, since they are usually prose', () => {
    const report = checkGrounding('There are three things worth saying here.', sources, {
      skipProperNouns: true,
    })
    expect(kinds(report.violations)).not.toContain('number')
  })
})

describe('proper nouns', () => {
  it('catches an invented organisation', () => {
    const report = checkGrounding('BBC Introducing disagreed with the figure.', sources)
    expect(values(report.violations)).toContain('BBC Introducing')
  })

  it('carries a leading capitalised article into the reported phrase', () => {
    // Worth pinning rather than treating as a bug: the phrase is still caught,
    // and the value is only ever read by a human in a log line.
    const report = checkGrounding('The BBC Introducing team disagreed.', sources)
    expect(values(report.violations)).toContain('The BBC Introducing')
  })

  it('accepts an outlet named in the source', () => {
    const report = checkGrounding('Music Business Worldwide reported the figure.', sources)
    expect(report.ok).toBe(true)
  })

  it('ignores a run of ordinary capitalised words', () => {
    const report = checkGrounding('The New Single is out.', sources)
    expect(kinds(report.violations)).not.toContain('proper-noun')
  })

  it('does not let a possessive break the match against the source', () => {
    const report = checkGrounding("Music Business Worldwide's figure was 200.", sources)
    expect(kinds(report.violations)).not.toContain('proper-noun')
  })

  it('can be skipped, since it is the noisiest of the four', () => {
    const report = checkGrounding('The BBC Introducing team disagreed.', sources, {
      skipProperNouns: true,
    })
    expect(report.ok).toBe(true)
  })

  it('needs two capitalised words, so a sentence-initial capital is not a name', () => {
    const report = checkGrounding('Spotify cut the team.', sources)
    expect(kinds(report.violations)).not.toContain('proper-noun')
  })
})

describe('the allow list', () => {
  it('lets a known name through even when the source never mentions it', () => {
    const report = checkGrounding('Total Audio Promo has seen this before.', sources, {
      allow: ['Total Audio Promo'],
    })
    expect(report.ok).toBe(true)
  })

  it('matches the allow list case-insensitively', () => {
    const report = checkGrounding('TOTAL AUDIO PROMO has seen this before.', sources, {
      allow: ['total audio promo'],
    })
    expect(report.ok).toBe(true)
  })

  it('allows a link the caller vouches for', () => {
    const report = checkGrounding('See https://newsjack.cc/pricing', sources, {
      allow: ['https://newsjack.cc/pricing'],
      skipProperNouns: true,
    })
    expect(report.ok).toBe(true)
  })
})

describe('normalisation and reporting', () => {
  it('ignores accents when matching', () => {
    const report = checkGrounding('Beyoncé Knowles said nothing.', [
      'Beyonce Knowles said nothing.',
    ])
    expect(report.ok).toBe(true)
  })

  it('ignores case when matching', () => {
    const report = checkGrounding('MUSIC BUSINESS WORLDWIDE reported it.', sources)
    expect(report.ok).toBe(true)
  })

  it('reports a repeated fabrication once', () => {
    const report = checkGrounding(
      'Contact editor@madeup.example.com. Again, editor@madeup.example.com.',
      sources
    )
    expect(report.violations.filter((v) => v.kind === 'email')).toHaveLength(1)
  })

  it('summarises violations in one line for the log', () => {
    const report = checkGrounding('Read https://invented.example.org/story', sources)
    expect(describeViolations(report.violations)).toContain(
      'url "https://invented.example.org/story"'
    )
  })

  it('summarises an empty list as an empty string', () => {
    expect(describeViolations([])).toBe('')
  })
})
