import type { NewsjackClient } from '../client'
import type { RoastParams, RoastResult } from '../types'

type HostedRoast = {
  overall_score: number
  verdict: string
  rewrite: string
  scores: Record<string, { score: number; comment: string }>
  timeliness: { matched_story?: string | null; peaking_story?: string | null }
  [key: string]: unknown
}

function dimensions(roast?: HostedRoast): Array<{ score: number; comment: string }> {
  return Object.values(roast?.scores ?? {})
}

function trendStories(roast?: HostedRoast): string[] {
  return [roast?.timeliness?.matched_story, roast?.timeliness?.peaking_story].filter(
    (value): value is string => Boolean(value)
  )
}

export class RoastResource {
  constructor(private client: NewsjackClient) {}

  /** Run the authenticated, allowance-aware hosted roast operation. */
  async critique(params: RoastParams): Promise<RoastResult> {
    const result = await this.client.agentOperations.invokeChecked<HostedRoast>('roast_post', {
      post_content: params.draftText,
      platform: params.platform ?? 'twitter',
    })
    const roast = result.structuredContent
    const scores = dimensions(roast)
    return {
      headlineVerdict: roast?.verdict ?? '',
      roastScore: roast?.overall_score ?? 0,
      critique: scores
        .map((score) => score.comment)
        .filter(Boolean)
        .join(' '),
      actionableFixes: scores.filter((score) => score.score < 7).map((score) => score.comment),
      rewrittenPost: roast?.rewrite ?? '',
      trendingContextUsed: trendStories(roast),
    }
  }
}
