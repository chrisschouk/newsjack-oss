import { describe, it, expect } from 'vitest'
import {
  DEFAULT_STORY_FILTERS,
  RELEVANCE_OPTIONS,
  TIMEFRAME_OPTIONS,
  industriesToQuery,
  isDefaultStoryFilters,
  parseStoryFilters,
  sinceIso,
  storyFiltersToQuery,
  type StoryFilters,
} from './filters'

const parse = (query: string) => parseStoryFilters(new URLSearchParams(query))

describe('reading filters out of the URL', () => {
  it('returns the defaults for a bare URL', () => {
    expect(parse('')).toEqual(DEFAULT_STORY_FILTERS)
  })

  it('reads every filter', () => {
    expect(parse('sort=recent&when=24h&min=0.7&industries=music,tech')).toEqual({
      sort: 'recent',
      timeframe: '24h',
      minRelevance: 0.7,
      industries: ['music', 'tech'],
    })
  })

  it('falls back to the default rather than erroring on a hand-edited link', () => {
    expect(parse('sort=alphabetical').sort).toBe('relevance')
    expect(parse('when=fortnight').timeframe).toBe('7d')
    expect(parse('min=nonsense').minRelevance).toBe(0)
  })

  it('ignores a relevance the filter bar cannot show', () => {
    // Offering only three values and accepting any number would render no
    // active pill, so the feed would look unfiltered while being filtered.
    expect(parse('min=0.55').minRelevance).toBe(0)
    expect(parse('min=0.4').minRelevance).toBe(0.4)
  })

  it('drops the timeframe that used to mean a calendar year', () => {
    // ?when=2026 resolved to everything since 1 January 2026. It is gone, and
    // an old link degrades to the default week rather than to all time.
    expect(parse('when=2026').timeframe).toBe('7d')
    expect(TIMEFRAME_OPTIONS.map((o) => o.value)).not.toContain('2026')
  })

  it('tolerates spacing and empties in the industry list', () => {
    expect(parse('industries=music,,%20tech%20,').industries).toEqual(['music', 'tech'])
  })
})

describe('writing filters back to the URL', () => {
  it('leaves the defaults out, so an unfiltered feed has a clean URL', () => {
    expect(storyFiltersToQuery(DEFAULT_STORY_FILTERS)).toBe('')
  })

  it('round-trips a filtered view', () => {
    const filters: StoryFilters = {
      sort: 'recent',
      timeframe: '30d',
      minRelevance: 0.4,
      industries: ['live-touring'],
    }
    expect(parse(storyFiltersToQuery(filters).slice(1))).toEqual(filters)
  })

  it('knows when nothing is filtered', () => {
    expect(isDefaultStoryFilters(DEFAULT_STORY_FILTERS)).toBe(true)
    expect(isDefaultStoryFilters({ ...DEFAULT_STORY_FILTERS, timeframe: 'all' })).toBe(false)
    expect(isDefaultStoryFilters({ ...DEFAULT_STORY_FILTERS, industries: ['music'] })).toBe(false)
  })
})

describe('the timeframe cutoff', () => {
  const now = new Date('2026-09-01T12:00:00Z')

  it('counts back from now for every span', () => {
    expect(sinceIso('24h', now)).toBe('2026-08-31T12:00:00.000Z')
    expect(sinceIso('3d', now)).toBe('2026-08-29T12:00:00.000Z')
    expect(sinceIso('7d', now)).toBe('2026-08-25T12:00:00.000Z')
    expect(sinceIso('30d', now)).toBe('2026-08-02T12:00:00.000Z')
  })

  it('has no cutoff for all time', () => {
    expect(sinceIso('all', now)).toBeNull()
  })

  it('gives every offered option a cutoff or a deliberate null', () => {
    for (const option of TIMEFRAME_OPTIONS) {
      const since = sinceIso(option.value, now)
      if (option.value === 'all') expect(since, option.value).toBeNull()
      else expect(since, option.value).not.toBeNull()
    }
  })
})

describe('an empty selection means every industry I follow', () => {
  it('expands to the account\'s own set', () => {
    expect(industriesToQuery([], ['music', 'tech'])).toEqual(['music', 'tech'])
  })

  it('leaves an explicit selection alone', () => {
    expect(industriesToQuery(['tech'], ['music', 'tech'])).toEqual(['tech'])
  })

  it('stays empty for an account with no industries', () => {
    // A new account has none. The query must not be handed a list that filters
    // to nothing on the strength of a default.
    expect(industriesToQuery([], [])).toEqual([])
  })
})

describe('the relevance options', () => {
  it('offers "all" as the default, so nothing is hidden by accident', () => {
    expect(RELEVANCE_OPTIONS[0].value).toBe(0)
    expect(DEFAULT_STORY_FILTERS.minRelevance).toBe(0)
  })
})
