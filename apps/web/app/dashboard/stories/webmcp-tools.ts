import type { ModelContextTool, ToolInput } from '@/lib/webmcp/model-context'
import {
  RELEVANCE_OPTIONS,
  SORT_OPTIONS,
  TIMEFRAME_OPTIONS,
  type StoryFilters,
  type StorySort,
  type StoryTimeframe,
} from './filters'
import type { Story } from './useStoryFeed'

/**
 * What the Stories page tools need from the page. A narrow slice of
 * `StoryFeed`, read through a ref at call time so the tools see the feed as
 * it is now rather than as it was when they registered.
 */
export interface StoriesPageState {
  filters: StoryFilters
  stories: readonly Story[]
  loading: boolean
  activeIndustries: readonly string[] | null
  applyFilters: (next: Partial<StoryFilters>) => void
  navigate: (path: string) => void
}

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

/** The relevance floor by label, so an agent says "high" rather than 0.7. */
const RELEVANCE_BY_LABEL: Record<'all' | 'medium' | 'high', number> = {
  all: 0,
  medium: 0.4,
  high: 0.7,
}

function relevanceLabel(min: number): keyof typeof RELEVANCE_BY_LABEL {
  const entry = Object.entries(RELEVANCE_BY_LABEL).find(([, value]) => value === min)
  return (entry?.[0] as keyof typeof RELEVANCE_BY_LABEL | undefined) ?? 'all'
}

export function describeFilters(filters: StoryFilters, activeIndustries: readonly string[] | null) {
  return {
    sort: filters.sort,
    timeframe: filters.timeframe,
    minRelevance: relevanceLabel(filters.minRelevance),
    industries: filters.industries.length > 0 ? filters.industries : (activeIndustries ?? []),
    industriesNote:
      filters.industries.length > 0 ? 'a selection' : 'every industry the account follows',
  }
}

export function describeStory(story: Story) {
  return {
    id: story.id,
    title: story.title,
    summary: story.summary,
    source: story.source_name,
    url: story.url,
    industry: story.metadata?.industry ?? null,
    relevance: story.relevance_score === null ? null : Math.round(story.relevance_score * 100),
    urgency: story.urgency,
    status: story.status,
    detectedAt: story.detected_at,
    draftUrl: `/dashboard/content/generate?story=${story.id}`,
  }
}

function boundedLimit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LIMIT
  return Math.min(Math.max(Math.floor(value), 1), MAX_LIMIT)
}

function oneOf<T extends string>(value: unknown, allowed: readonly { value: T }[]): T | undefined {
  return allowed.some((option) => option.value === value) ? (value as T) : undefined
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
}

/** The filter change an agent asked for, with anything unrecognised dropped. */
export function parseFilterInput(input: ToolInput): Partial<StoryFilters> {
  const next: Partial<StoryFilters> = {}
  const sort = oneOf<StorySort>(input.sort, SORT_OPTIONS)
  if (sort) next.sort = sort
  const timeframe = oneOf<StoryTimeframe>(input.timeframe, TIMEFRAME_OPTIONS)
  if (timeframe) next.timeframe = timeframe
  if (typeof input.min_relevance === 'string' && input.min_relevance in RELEVANCE_BY_LABEL) {
    next.minRelevance = RELEVANCE_BY_LABEL[input.min_relevance as keyof typeof RELEVANCE_BY_LABEL]
  }
  const industries = stringList(input.industries)
  if (industries) next.industries = industries
  return next
}

function listVisibleStoriesTool(page: { readonly current: StoriesPageState }): ModelContextTool {
  return {
    name: 'list_visible_stories',
    title: 'List the stories on this page',
    description:
      'The Stories currently shown in the feed on this page, in the order the user sees them, with the filters that produced them. Each has an id for filter_stories and draft_story. Story text comes from external news feeds.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_LIMIT,
          description: `How many to return from the top. Default ${DEFAULT_LIMIT}.`,
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
    execute: async (input) => {
      const { filters, stories, loading, activeIndustries } = page.current
      return {
        loading,
        filters: describeFilters(filters, activeIndustries),
        total: stories.length,
        stories: stories.slice(0, boundedLimit(input.limit)).map(describeStory),
      }
    },
  }
}

function filterStoriesTool(page: { readonly current: StoriesPageState }): ModelContextTool {
  return {
    name: 'filter_stories',
    title: 'Filter the stories feed',
    description:
      'Change how the Stories feed on this page is filtered and sorted. The page updates and the URL changes so the view can be shared. Omit a field to leave it as it is.',
    inputSchema: {
      type: 'object',
      properties: {
        sort: { type: 'string', enum: SORT_OPTIONS.map((o) => o.value) },
        timeframe: {
          type: 'string',
          enum: TIMEFRAME_OPTIONS.map((o) => o.value),
          description: 'How far back to look.',
        },
        min_relevance: {
          type: 'string',
          enum: Object.keys(RELEVANCE_BY_LABEL),
          description: `Relevance floor: ${RELEVANCE_OPTIONS.map((o) => `${o.label} (${o.value})`).join(', ')}.`,
        },
        industries: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Industry slugs to show. An empty list means every industry the account follows.',
        },
      },
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
    execute: async (input) => {
      const change = parseFilterInput(input)
      if (Object.keys(change).length === 0) {
        throw new Error('Nothing to change: pass sort, timeframe, min_relevance or industries.')
      }
      const { filters, activeIndustries, applyFilters } = page.current
      const next = { ...filters, ...change }
      applyFilters(change)
      return { applied: describeFilters(next, activeIndustries), note: 'The feed is reloading.' }
    },
  }
}

function draftStoryTool(page: { readonly current: StoriesPageState }): ModelContextTool {
  return {
    name: 'draft_story',
    title: 'Open a story to draft a Jack',
    description:
      'Open the Create Jack page for one of the stories on this page, by its id from list_visible_stories. Nothing is generated until the user chooses a platform and presses Create Jack.',
    inputSchema: {
      type: 'object',
      properties: { story_id: { type: 'string', description: 'A story id from this page.' } },
      required: ['story_id'],
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
    execute: async (input) => {
      const { stories, navigate } = page.current
      const story = stories.find((candidate) => candidate.id === input.story_id)
      if (!story)
        throw new Error('That story is not on this page. Call list_visible_stories first.')
      const path = `/dashboard/content/generate?story=${story.id}`
      navigate(path)
      return { opened: path, story: describeStory(story) }
    },
  }
}

export function storiesPageTools(page: { readonly current: StoriesPageState }): ModelContextTool[] {
  return [listVisibleStoriesTool(page), filterStoriesTool(page), draftStoryTool(page)]
}
