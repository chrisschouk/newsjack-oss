/**
 * Tests for source attribution.
 *
 * The whole point of building this line from the story record rather than
 * asking the model for it is that it is always correct, so most of these are
 * about the cases where "always" is doing work: a story with no URL, a draft
 * that already credited itself, a Twitter post with 280 characters to share.
 */

import { describe, it, expect } from 'vitest'
import {
  attributionLine,
  attributionCost,
  appendAttribution,
  splitAttribution,
} from './attribution'

const story = { source_name: 'Music Business Worldwide', url: 'https://example.com/cuts' }

describe('attributionLine', () => {
  it('joins the outlet and the link with a comma', () => {
    expect(attributionLine(story)).toBe(
      'Source: Music Business Worldwide, https://example.com/cuts'
    )
  })

  it('never uses a dash, which the house rules ban as a connector', () => {
    expect(attributionLine(story)).not.toMatch(/[–—]/)
  })

  it('falls back to the outlet alone when there is no URL', () => {
    expect(attributionLine({ source_name: 'Billboard', url: null })).toBe('Source: Billboard')
  })

  it('falls back to the URL alone when the outlet is unknown', () => {
    expect(attributionLine({ source_name: null, url: 'https://example.com/x' })).toBe(
      'Source: https://example.com/x'
    )
  })

  it('is null when there is nothing to credit', () => {
    expect(attributionLine({ source_name: null, url: null })).toBeNull()
  })

  it('treats whitespace-only fields as absent', () => {
    expect(attributionLine({ source_name: '   ', url: '  ' })).toBeNull()
  })

  it('trims the values it is given', () => {
    expect(attributionLine({ source_name: '  Billboard  ', url: null })).toBe('Source: Billboard')
  })
})

describe('attributionCost', () => {
  it('counts the line plus the blank line separating it from the post', () => {
    const line = attributionLine(story) as string
    expect(attributionCost(story)).toBe(line.length + 2)
  })

  it('is zero when there is nothing to append', () => {
    expect(attributionCost({ source_name: null, url: null })).toBe(0)
  })

  it('leaves a workable tweet: the credit fits inside 280 with room to write', () => {
    expect(attributionCost(story)).toBeLessThan(140)
  })
})

describe('appendAttribution', () => {
  it('adds the line after a blank line', () => {
    expect(appendAttribution('Spotify cut the podcast team.', story)).toBe(
      'Spotify cut the podcast team.\n\nSource: Music Business Worldwide, https://example.com/cuts'
    )
  })

  it('returns the post untouched when there is nothing to credit', () => {
    const post = 'Spotify cut the podcast team.'
    expect(appendAttribution(post, { source_name: null, url: null })).toBe(post)
  })

  it('does not add a second credit when the draft already ends with one', () => {
    const post = 'Spotify cut the team.\n\nSource: Someone else'
    expect(appendAttribution(post, story)).toBe(post)
  })

  it('recognises "Via:" and "Credit:" as an existing credit', () => {
    for (const prefix of ['Via', 'Credit', 'source', 'VIA']) {
      const post = `Spotify cut the team.\n\n${prefix}: Music Business Worldwide`
      expect(appendAttribution(post, story)).toBe(post)
    }
  })

  it('does not repeat a link the model already worked into the post', () => {
    const post = 'Spotify cut the team, per https://example.com/cuts which broke it.'
    expect(appendAttribution(post, story)).toBe(post)
  })

  it('still credits the outlet when the draft mentions a different link', () => {
    const post = 'Spotify cut the team. See https://example.com/other for context.'
    expect(appendAttribution(post, story)).toContain('Source: Music Business Worldwide')
  })

  it('collapses trailing whitespace rather than stacking blank lines', () => {
    expect(appendAttribution('Spotify cut the team.\n\n\n  ', story)).toBe(
      'Spotify cut the team.\n\nSource: Music Business Worldwide, https://example.com/cuts'
    )
  })

  it('leaves an empty draft empty instead of returning a bare credit', () => {
    expect(appendAttribution('   ', story)).toBe('')
  })

  it('preserves paragraph breaks inside the post', () => {
    const post = 'First line.\n\nSecond paragraph.'
    expect(appendAttribution(post, story)).toBe(
      'First line.\n\nSecond paragraph.\n\nSource: Music Business Worldwide, https://example.com/cuts'
    )
  })

  it('is idempotent: appending twice adds one credit', () => {
    const once = appendAttribution('Spotify cut the team.', story)
    expect(appendAttribution(once, story)).toBe(once)
  })
})

describe('splitAttribution', () => {
  const credit = 'Source: Music Business Worldwide, https://example.com/cuts'

  it('holds the credit aside so a rewrite never sees it', () => {
    expect(splitAttribution(`Spotify cut the team.\n\n${credit}`)).toEqual({
      body: 'Spotify cut the team.',
      attribution: credit,
    })
  })

  it('leaves a post with no credit alone', () => {
    expect(splitAttribution('Spotify cut the team.')).toEqual({
      body: 'Spotify cut the team.',
      attribution: null,
    })
  })

  it('does not mistake an ordinary last line for a credit', () => {
    const post = 'Spotify cut the team.\n\nPitch the orphaned shows on Monday.'
    expect(splitAttribution(post).attribution).toBeNull()
    expect(splitAttribution(post).body).toBe(post)
  })

  it('round-trips with appendAttribution', () => {
    const story = { source_name: 'Music Business Worldwide', url: 'https://example.com/cuts' }
    const withCredit = appendAttribution('Spotify cut the team.', story)
    const { body, attribution } = splitAttribution(withCredit)
    expect(`${body}\n\n${attribution}`).toBe(withCredit)
  })

  it('keeps paragraph breaks in the body', () => {
    const { body } = splitAttribution(`One.\n\nTwo.\n\n${credit}`)
    expect(body).toBe('One.\n\nTwo.')
  })
})
