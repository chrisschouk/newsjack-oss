import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_STORY_FILTERS } from './filters'
import type { Story } from './useStoryFeed'
import {
  describeFilters,
  parseFilterInput,
  storiesPageTools,
  type StoriesPageState,
} from './webmcp-tools'

function story(id: string, relevance: number): Story {
  return {
    id,
    title: `Story ${id}`,
    summary: null,
    url: `https://example.com/${id}`,
    source_name: 'Example',
    relevance_score: relevance,
    urgency: 'high',
    status: 'new',
    detected_at: '2026-09-05T07:00:00.000Z',
    metadata: { industry: 'music' },
  }
}

function page(overrides: Partial<StoriesPageState> = {}): { current: StoriesPageState } {
  return {
    current: {
      filters: DEFAULT_STORY_FILTERS,
      stories: [story('a', 0.91), story('b', 0.42)],
      loading: false,
      activeIndustries: ['music', 'tech'],
      applyFilters: vi.fn(),
      navigate: vi.fn(),
      ...overrides,
    },
  }
}

const signal = new AbortController().signal
const byName = (state: { current: StoriesPageState }) =>
  Object.fromEntries(storiesPageTools(state).map((tool) => [tool.name, tool]))

describe('parseFilterInput', () => {
  it('maps agent-friendly labels onto the page’s filter values and drops the unknown', () => {
    expect(
      parseFilterInput({
        sort: 'recent',
        timeframe: '24h',
        min_relevance: 'high',
        industries: ['music', ''],
      })
    ).toEqual({ sort: 'recent', timeframe: '24h', minRelevance: 0.7, industries: ['music'] })
    expect(
      parseFilterInput({ sort: 'sideways', timeframe: 'forever', min_relevance: 0.9 })
    ).toEqual({})
  })
})

describe('describeFilters', () => {
  it('spells out that an empty selection means everything the account follows', () => {
    const described = describeFilters(DEFAULT_STORY_FILTERS, ['music', 'tech'])
    expect(described.industries).toEqual(['music', 'tech'])
    expect(described.industriesNote).toMatch(/every industry/)
    expect(described.minRelevance).toBe('all')
  })
})

describe('Stories page tools', () => {
  it('list_visible_stories reads the feed as it is now, not as it was at registration', async () => {
    const state = page()
    const tools = byName(state)
    state.current = { ...state.current, stories: [story('c', 0.5)] }

    const result = (await tools.list_visible_stories.execute({}, { signal })) as {
      total: number
      stories: Array<{ id: string; relevance: number; draftUrl: string }>
    }

    expect(result.total).toBe(1)
    expect(result.stories[0]).toMatchObject({
      id: 'c',
      relevance: 50,
      draftUrl: '/dashboard/content/generate?story=c',
    })
    expect(tools.list_visible_stories.annotations?.untrustedContentHint).toBe(true)
    expect(tools.list_visible_stories.annotations?.readOnlyHint).toBe(true)
  })

  it('filter_stories applies the change through the page and refuses a no-op', async () => {
    const state = page()
    const tools = byName(state)

    const result = (await tools.filter_stories.execute(
      { timeframe: '24h', min_relevance: 'medium' },
      { signal }
    )) as {
      applied: { timeframe: string; minRelevance: string }
    }

    expect(state.current.applyFilters).toHaveBeenCalledWith({ timeframe: '24h', minRelevance: 0.4 })
    expect(result.applied).toMatchObject({ timeframe: '24h', minRelevance: 'medium' })
    await expect(tools.filter_stories.execute({ sort: 'sideways' }, { signal })).rejects.toThrow(
      'Nothing to change'
    )
  })

  it('draft_story opens the Create Jack page for a story on this page only', async () => {
    const state = page()
    const tools = byName(state)

    const result = (await tools.draft_story.execute({ story_id: 'b' }, { signal })) as {
      opened: string
    }

    expect(result.opened).toBe('/dashboard/content/generate?story=b')
    expect(state.current.navigate).toHaveBeenCalledWith('/dashboard/content/generate?story=b')
    await expect(tools.draft_story.execute({ story_id: 'zzz' }, { signal })).rejects.toThrow(
      'not on this page'
    )
    expect(tools.draft_story.annotations?.consequentialHint).toBe(false)
  })
})
