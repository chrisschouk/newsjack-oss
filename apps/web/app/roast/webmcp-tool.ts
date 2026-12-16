'use client'

import type { ModelContextTool } from '@/lib/webmcp/model-context'
import { useLiveRef, useWebMCPTools } from '@/lib/webmcp/useWebMCPTools'
import type { Platform, PublicRoastController } from './RoastClient'

export const ROAST_MAX_LENGTH = 3000

function platformOf(value: unknown): Platform {
  return value === 'linkedin' ? 'linkedin' : 'twitter'
}

/**
 * `roast_draft`, registered only on `/roast`.
 *
 * Named apart from the hosted `roast_post` so a signed-in visitor gets both
 * without a name clash: this one runs the page's own public roast, visibly,
 * and needs no account. Its output is a critique of, and a rewrite of, text
 * the agent supplied, which is why it carries `untrustedContentHint`.
 */
export function roastDraftTool(controller: {
  readonly current: PublicRoastController
}): ModelContextTool {
  return {
    name: 'roast_draft',
    title: 'Roast a draft post',
    description:
      'Run the free NewsJack roast on a draft Twitter/X or LinkedIn post, right here on the page: a blunt editorial critique scored on hook, brevity, platform fit, voice and whether the post is riding a story that is still moving, plus a rewrite. Spends one of the free roasts for the day; no account needed.',
    inputSchema: {
      type: 'object',
      properties: {
        post: {
          type: 'string',
          maxLength: ROAST_MAX_LENGTH,
          description: 'The draft post text.',
        },
        platform: {
          type: 'string',
          enum: ['twitter', 'linkedin'],
          description: 'Which platform the post is for. Default twitter.',
        },
      },
      required: ['post'],
    },
    annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false },
    execute: async (input) => {
      const post =
        typeof input.post === 'string' ? input.post.trim().slice(0, ROAST_MAX_LENGTH) : ''
      if (!post) throw new Error('post is required.')

      const outcome = await controller.current.runWith(post, platformOf(input.platform), 'webmcp')
      if (!outcome.ok) throw new Error(outcome.error)

      const { roast, shareId, rewriteTruncated } = outcome.data
      return {
        overallScore: roast.overall_score,
        verdict: roast.verdict,
        scores: roast.scores,
        timeliness: roast.timeliness,
        rewrite: roast.rewrite,
        rewriteTruncated,
        shareUrl: shareId ? `/roast/${shareId}` : null,
      }
    },
  }
}

export function useRoastWebMCPTool(controller: PublicRoastController): void {
  const live = useLiveRef(controller)
  useWebMCPTools(() => [roastDraftTool(live)])
}
