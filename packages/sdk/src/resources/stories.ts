import { NewsjackApiError } from '../errors'
import type { NewsjackClient } from '../client'
import type { Story, StoryCategory, StoryListParams, StoryListResponse } from '../types'

type StoryRow = Record<string, unknown>

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function number(value: unknown): number {
  return typeof value === 'number' ? value : Number(value) || 0
}

function toStory(row: StoryRow): Story {
  const metadata =
    typeof row.metadata === 'object' && row.metadata !== null
      ? (row.metadata as Record<string, unknown>)
      : {}
  return {
    id: text(row.id),
    title: text(row.title),
    url: text(row.url),
    source: text(row.source_name),
    summary: text(row.summary),
    publishedAt: text(row.detected_at),
    relevanceScore: number(row.relevance_score),
    category: (text(metadata.industry) || 'general') as StoryCategory,
    createdAt: text(row.detected_at) || undefined,
  }
}

function unsupported(message: string): never {
  throw new NewsjackApiError({
    status: 400,
    code: 'UNSUPPORTED_SDK_OPTION',
    message,
    isRetryable: false,
  })
}

function rejectUnsupportedListOptions(params: StoryListParams): void {
  if (params.offset || params.search || params.timeframeHours || params.sort === 'trending') {
    unsupported('offset, search, timeframeHours, and trending sort are not supported.')
  }
}

function listArguments(params: StoryListParams): Record<string, unknown> {
  return {
    limit: params.limit,
    min_relevance: params.minRelevance,
    category: params.category,
    sort_by: params.sort ?? 'relevance',
  }
}

export class StoriesResource {
  constructor(private client: NewsjackClient) {}

  /** List the authenticated account's Stories through the hosted operation. */
  async list(params: StoryListParams = {}): Promise<StoryListResponse> {
    rejectUnsupportedListOptions(params)
    const result = await this.client.agentOperations.invokeChecked<{
      stories: StoryRow[]
      count: number
      [key: string]: unknown
    }>('list_stories', listArguments(params))
    const rows = result.structuredContent?.stories ?? []
    return {
      stories: rows.map(toStory),
      total: result.structuredContent?.count ?? rows.length,
      hasMore: false,
    }
  }

  /** Retrieve one owned Story through the hosted operation. */
  async get(id: string): Promise<Story> {
    const result = await this.client.agentOperations.invokeChecked<{
      story: StoryRow
      [key: string]: unknown
    }>('get_story', { story_id: id })
    return toStory(result.structuredContent?.story ?? {})
  }

  async refresh(): Promise<never> {
    return unsupported('Source refresh is not exposed as an API-key Agent Operation.')
  }
}
