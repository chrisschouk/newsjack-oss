/**
 * POST /api/generate — generate a social post from a story.
 *
 * Thin HTTP adapter. Auth, parse, call generatePost, respond. The
 * orchestration lives in lib/generate.ts; the route just bridges HTTP and
 * that module.
 */

import { authenticateRequest } from '@/lib/supabase/request-user'
import { describeAiError } from '@/lib/ai'
import {
  generatePost,
  GenerationClaimError,
  GenerationInputError,
  GenerationLimitError,
  GenerationPersistenceError,
  GenerationRefusedError,
} from '@/lib/generate'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { generateRequestSchema, type GenerateRequest } from './helpers'

/**
 * Stated rather than inherited, because the model chain now has a real worst
 * case. A `long` post budgets 1600 tokens and the primary model was measured at
 * 24.7s to 42s for one, against a 60s per-request timeout and two rungs. Add a
 * refusal retry and a slop repair pass and a legitimate slow generation can run
 * to a couple of minutes. Being killed by the platform mid-chain would surface
 * as a blank failure with nothing in the logs to explain it.
 */
export const maxDuration = 300

/**
 * The failures generatePost defines, each with the status that describes it.
 *
 * Split out of POST so adding one is not a complexity regression in the handler,
 * and so the ladder reads as a list rather than as control flow. Returns null
 * for anything that is not a generation-domain error, which is the caller's cue
 * to treat it as a provider fault.
 */
function domainErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof GenerationInputError) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  // 422 rather than 400: the request was fine, the story was the problem.
  if (error instanceof GenerationRefusedError) {
    return NextResponse.json({ error: error.message, reason: 'refused' }, { status: 422 })
  }
  if (error instanceof GenerationLimitError) {
    return NextResponse.json(
      {
        error: 'Daily Jack limit reached',
        limit: error.limit,
        used: error.used,
      },
      { status: 429 }
    )
  }
  // The claim itself failed, so nothing was spent and nothing was generated.
  // Separate from the 429: the user is not over their limit, and a claim that
  // errors must never be treated as permission to generate for free.
  if (error instanceof GenerationClaimError) {
    return NextResponse.json({ error: error.message }, { status: 503 })
  }
  if (error instanceof GenerationPersistenceError) {
    return NextResponse.json({ error: error.message }, { status: 503 })
  }
  return null
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await authenticateRequest(request)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Parse and validate request body
    let body: GenerateRequest
    try {
      body = generateRequestSchema.parse(await request.json())
    } catch (err) {
      const message =
        err instanceof z.ZodError
          ? err.errors[0]?.message || 'Invalid request body'
          : 'Invalid request body'
      return NextResponse.json({ error: message }, { status: 400 })
    }

    // Create a Jack
    const result = await generatePost(supabase, user.id, {
      storyId: body.storyId,
      platform: body.platform,
      format: body.format,
      article: body.article,
      notes: body.notes,
      controls: body.controls as Record<string, unknown> | undefined,
    })

    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    const known = domainErrorResponse(error)
    if (known) return known

    // A provider outage is a 503 with a message that says whether waiting helps,
    // not a blank 500. On 7 Aug 2026 an exhausted OpenRouter key showed every
    // user "Failed to create a Jack" with no hint that the app was fine and
    // a key needed topping up.
    const info = describeAiError(error)
    console.error(`Generation error [${info.reason}]: ${info.logDetail}`)
    return NextResponse.json(
      { error: info.clientMessage, reason: info.reason },
      { status: info.status }
    )
  }
}
