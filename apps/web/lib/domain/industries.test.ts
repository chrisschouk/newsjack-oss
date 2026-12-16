import { describe, it, expect } from 'vitest'
import {
  INDUSTRY_SLUGS,
  INDUSTRY_LABELS,
  INDUSTRY_OPTIONS,
  INDUSTRY_SLUG_SENTENCE,
  isIndustrySlug,
} from './industries'
import { INDUSTRIES } from '@/app/dashboard/settings/industries'
import { SOURCES } from '@/lib/engine/sources'
import { INDUSTRY_KEYWORDS } from '@/lib/engine/score'
import { COMMUNITY_SUBREDDITS } from '@/lib/engine/community/category-source'

describe('an industry is offered everywhere or nowhere', () => {
  // The type system already refuses a table that omits a slug. What it cannot
  // catch is a slug added with an empty list, which type-checks and then
  // silently monitors nothing, scores every story the same, or offers a filter
  // that matches no source.
  it('gives every industry at least one news source', () => {
    for (const slug of INDUSTRY_SLUGS) {
      expect(SOURCES[slug].length, slug).toBeGreaterThan(0)
    }
  })

  it('gives every industry signal and penalty words to score with', () => {
    for (const slug of INDUSTRY_SLUGS) {
      expect(INDUSTRY_KEYWORDS[slug].signal.length, slug).toBeGreaterThan(0)
      expect(INDUSTRY_KEYWORDS[slug].penalty.length, slug).toBeGreaterThan(0)
    }
  })

  it('gives every industry at least one subreddit', () => {
    for (const slug of INDUSTRY_SLUGS) {
      expect(COMMUNITY_SUBREDDITS[slug].length, slug).toBeGreaterThan(0)
    }
  })

  it('gives every industry a settings tile and a short label', () => {
    expect(INDUSTRIES.map((i) => i.id)).toEqual([...INDUSTRY_SLUGS])
    for (const industry of INDUSTRIES) {
      expect(industry.name.length, industry.id).toBeGreaterThan(0)
      expect(industry.focusExample.length, industry.id).toBeGreaterThan(0)
      expect(INDUSTRY_LABELS[industry.id], industry.id).toBeTruthy()
    }
  })

  it('offers the filter list in the declared order', () => {
    expect(INDUSTRY_OPTIONS.map((o) => o.slug)).toEqual([...INDUSTRY_SLUGS])
  })
})

describe('slugs coming back from the database', () => {
  it('accepts the ones actually stored in user_industries', () => {
    // The five in production on 31 August 2026. The column is plain text with
    // no check constraint, so this is the set that has to keep working.
    for (const stored of ['music', 'tech', 'marketing', 'live-touring', 'radio-podcast']) {
      expect(isIndustrySlug(stored), stored).toBe(true)
    }
  })

  it('rejects anything else rather than indexing a table with it', () => {
    expect(isIndustrySlug('gaming')).toBe(false)
    expect(isIndustrySlug('Music')).toBe(false)
    expect(isIndustrySlug(null)).toBe(false)
    expect(isIndustrySlug(undefined)).toBe(false)
  })
})

describe('the sentence the MCP shows an agent', () => {
  it('names every slug, generated rather than typed out', () => {
    for (const slug of INDUSTRY_SLUGS) {
      expect(INDUSTRY_SLUG_SENTENCE, slug).toContain(slug)
    }
  })
})
