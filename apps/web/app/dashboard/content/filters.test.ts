import { describe, it, expect } from 'vitest'
import {
  DEFAULT_FILTERS,
  STATUS_FILTERS,
  STATUS_FILTER_COLUMN,
  timeline,
  SEARCH_MAX_LENGTH,
  escapeLikeTerm,
  filtersToQuery,
  groupByDay,
  isDefaultFilters,
  parseContentFilters,
  sinceIso,
} from './filters'

describe('parseContentFilters', () => {
  it('returns the defaults for an empty query', () => {
    expect(parseContentFilters({})).toEqual(DEFAULT_FILTERS)
  })

  it('reads every supported filter', () => {
    expect(
      parseContentFilters({ platform: 'linkedin', when: '7d', status: 'waiting', q: 'spotify', page: '3' })
    ).toEqual({ platform: 'linkedin', when: '7d', status: 'waiting', q: 'spotify', page: 3 })
  })

  it('keeps the links the old two-value filter wrote working', () => {
    // ?status=published is in browser history and anything anyone has shared.
    // It meant the is_published boolean, and the status that now means is
    // 'posted'. Dropping it to 'all' would silently widen somebody's bookmark.
    expect(parseContentFilters({ status: 'published' }).status).toBe('posted')
    expect(parseContentFilters({ status: 'unpublished' }).status).toBe('draft')
  })

  it('reads the lifecycle status by its own name too', () => {
    expect(parseContentFilters({ status: 'ready' }).status).toBe('waiting')
    expect(parseContentFilters({ status: 'failed' }).status).toBe('failed')
  })

  it('falls back to the default for an unknown value rather than erroring', () => {
    expect(parseContentFilters({ platform: 'tiktok' }).platform).toBe('all')
    expect(parseContentFilters({ when: 'last-tuesday' }).when).toBe('all')
    expect(parseContentFilters({ status: 'schrodinger' }).status).toBe('all')
  })

  it('floors the page at 1', () => {
    expect(parseContentFilters({ page: '0' }).page).toBe(1)
    expect(parseContentFilters({ page: '-4' }).page).toBe(1)
    expect(parseContentFilters({ page: 'banana' }).page).toBe(1)
    expect(parseContentFilters({ page: '2.7' }).page).toBe(2)
  })

  it('trims and caps the search term', () => {
    expect(parseContentFilters({ q: '  spotify  ' }).q).toBe('spotify')
    expect(parseContentFilters({ q: 'x'.repeat(500) }).q.length).toBe(SEARCH_MAX_LENGTH)
  })

  it('takes the first value when a param is repeated', () => {
    expect(parseContentFilters({ platform: ['linkedin', 'twitter'] }).platform).toBe('linkedin')
  })
})

describe('sinceIso', () => {
  const now = new Date('2026-08-03T12:00:00.000Z')

  it('is null for all time', () => {
    expect(sinceIso('all', now)).toBeNull()
  })

  it('offsets by the right number of days', () => {
    expect(sinceIso('24h', now)).toBe('2026-08-02T12:00:00.000Z')
    expect(sinceIso('7d', now)).toBe('2026-07-27T12:00:00.000Z')
    expect(sinceIso('30d', now)).toBe('2026-07-04T12:00:00.000Z')
  })
})

describe('escapeLikeTerm', () => {
  it('escapes the LIKE wildcards so a search cannot silently widen', () => {
    expect(escapeLikeTerm('100%')).toBe('100\\%')
    expect(escapeLikeTerm('a_b')).toBe('a\\_b')
    expect(escapeLikeTerm('back\\slash')).toBe('back\\\\slash')
  })

  it('strips the characters that would break PostgREST filter parsing', () => {
    expect(escapeLikeTerm('spotify, apple')).toBe('spotify  apple')
    expect(escapeLikeTerm('(deal)')).toBe('deal')
  })

  it('caps the length', () => {
    expect(escapeLikeTerm('x'.repeat(400)).length).toBe(SEARCH_MAX_LENGTH)
  })

  it('is empty for an empty term', () => {
    expect(escapeLikeTerm('')).toBe('')
    expect(escapeLikeTerm('   ')).toBe('')
  })
})

describe('isDefaultFilters', () => {
  it('ignores the page number, which is not a filter', () => {
    expect(isDefaultFilters({ ...DEFAULT_FILTERS, page: 4 })).toBe(true)
  })

  it('is false as soon as anything is set', () => {
    expect(isDefaultFilters({ ...DEFAULT_FILTERS, platform: 'twitter' })).toBe(false)
    expect(isDefaultFilters({ ...DEFAULT_FILTERS, q: 'spotify' })).toBe(false)
  })
})

describe('filtersToQuery', () => {
  it('is empty for the defaults', () => {
    expect(filtersToQuery(DEFAULT_FILTERS)).toBe('')
  })

  it('omits page 1 but keeps later pages', () => {
    expect(filtersToQuery({ ...DEFAULT_FILTERS, page: 1 })).toBe('')
    expect(filtersToQuery({ ...DEFAULT_FILTERS, page: 2 })).toBe('?page=2')
  })

  it('round-trips through parseContentFilters', () => {
    const filters = { platform: 'linkedin', when: '30d', status: 'draft', q: 'spotify', page: 5 } as const
    const query = filtersToQuery(filters)
    const parsed = parseContentFilters(Object.fromEntries(new URLSearchParams(query.slice(1))))
    expect(parsed).toEqual(filters)
  })
})

describe('groupByDay', () => {
  const now = new Date('2026-08-03T12:00:00.000Z')
  const post = (created_at: string) => ({ created_at })

  it('labels today and yesterday', () => {
    const groups = groupByDay(
      [post('2026-08-03T09:00:00.000Z'), post('2026-08-02T09:00:00.000Z')],
      now
    )
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday'])
  })

  it('collects same-day posts into one group, in order', () => {
    const groups = groupByDay(
      [post('2026-08-03T11:00:00.000Z'), post('2026-08-03T09:00:00.000Z')],
      now
    )
    expect(groups).toHaveLength(1)
    expect(groups[0].items).toHaveLength(2)
    expect(groups[0].items[0].created_at).toBe('2026-08-03T11:00:00.000Z')
  })

  it('names an older day in this year without the year', () => {
    const [group] = groupByDay([post('2026-06-12T09:00:00.000Z')], now)
    expect(group.label).toBe('Friday 12 June')
  })

  it('includes the year for a day in a previous year', () => {
    const [group] = groupByDay([post('2025-11-04T09:00:00.000Z')], now)
    expect(group.label).toBe('4 November 2025')
  })

  it('keeps the incoming order of groups', () => {
    const groups = groupByDay(
      [post('2026-08-03T09:00:00.000Z'), post('2026-07-01T09:00:00.000Z'), post('2026-08-02T09:00:00.000Z')],
      now
    )
    expect(groups.map((g) => g.key)).toEqual(['2026-08-03', '2026-07-01', '2026-08-02'])
  })

  it('handles an empty list', () => {
    expect(groupByDay([], now)).toEqual([])
  })

  it('does not throw on an unparseable timestamp', () => {
    const [group] = groupByDay([post('not-a-date')], now)
    expect(group.label).toBe('Undated')
  })
})


describe('what the library sorts by', () => {
  it('sorts a queue by when it is due, soonest first', () => {
    // The whole point: a post due in an hour has to sit above one due next
    // week, and authoring order says nothing about either.
    expect(timeline('scheduled')).toEqual({ column: 'scheduled_for', ascending: true })
    expect(timeline('waiting')).toEqual({ column: 'scheduled_for', ascending: true })
  })

  it('sorts everything else by when it was written, newest first', () => {
    for (const status of ['all', 'draft', 'posted', 'failed'] as const) {
      expect(timeline(status), status).toEqual({ column: 'created_at', ascending: false })
    }
  })
})

describe('every offered status filter can be queried', () => {
  it('maps each non-all option to a lifecycle status', () => {
    // A filter the bar offers and the page cannot translate would render an
    // active pill over an unfiltered list.
    for (const option of STATUS_FILTERS) {
      if (option.value === 'all') continue
      expect(STATUS_FILTER_COLUMN[option.value], option.value).toBeDefined()
    }
  })
})

describe('groupByDay with a chosen timestamp', () => {
  const now = new Date('2026-09-01T12:00:00Z')

  it('groups by the due date when told to', () => {
    const items = [
      { created_at: '2026-08-01T09:00:00Z', scheduled_for: '2026-09-01T09:00:00Z' },
      { created_at: '2026-08-02T09:00:00Z', scheduled_for: '2026-09-02T09:00:00Z' },
    ]
    const groups = groupByDay(items, now, (i) => i.scheduled_for)
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Tomorrow'])
  })

  it('files a row with no chosen timestamp under Undated rather than dropping it', () => {
    const items = [{ created_at: '2026-08-01T09:00:00Z', scheduled_for: null }]
    const groups = groupByDay(items, now, (i) => i.scheduled_for)
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('Undated')
    expect(groups[0].items).toHaveLength(1)
  })

  it('still groups by created_at by default', () => {
    const items = [{ created_at: '2026-09-01T09:00:00Z' }]
    expect(groupByDay(items, now)[0].label).toBe('Today')
  })
})
