import { describe, expect, it } from 'vitest'
import { filterGroup, summariseSelection } from './FilterAccordion'

const WHEN = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: '7 days' },
] as const

const INDUSTRIES = [
  { value: 'music', label: 'Music' },
  { value: 'tech', label: 'Tech' },
  { value: 'marketing', label: 'Marketing' },
]

describe('summariseSelection', () => {
  it('shows the chosen label for a single choice', () => {
    expect(summariseSelection(WHEN, '7d')).toBe('7 days')
  })

  it('shows the default option by its own label rather than a blank', () => {
    expect(summariseSelection(WHEN, 'all')).toBe('All time')
  })

  it('lists the chosen labels of a toggle list in option order', () => {
    expect(summariseSelection(INDUSTRIES, ['marketing', 'music'])).toBe('Music, Marketing')
  })

  it('collapses a toggle list with everything chosen to All', () => {
    expect(summariseSelection(INDUSTRIES, ['music', 'tech', 'marketing'])).toBe('All')
  })

  it('falls back to All when nothing matches, so a row never reads blank', () => {
    expect(summariseSelection(WHEN, 'never-an-option')).toBe('All')
    expect(summariseSelection(INDUSTRIES, [])).toBe('All')
  })

  it('reads numeric options by label', () => {
    const relevance = [
      { value: 0, label: 'All' },
      { value: 0.7, label: 'High only' },
    ]
    expect(summariseSelection(relevance, 0.7)).toBe('High only')
  })
})

describe('filterGroup', () => {
  it('hands the typed onChange the value it is given', () => {
    const seen: string[] = []
    const group = filterGroup({
      key: 'when',
      label: 'When',
      options: WHEN,
      value: 'all',
      onChange: (value: (typeof WHEN)[number]['value']) => seen.push(value),
    })
    group.onChange('24h')
    expect(seen).toEqual(['24h'])
  })
})
