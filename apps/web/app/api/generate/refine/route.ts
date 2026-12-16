/**
 * POST /api/generate/refine — apply one requested change to an existing post.
 *
 * Thin HTTP adapter, the same shape as /api/generate: auth, parse, delegate,
 * respond. The orchestration lives in lib/refine-post.ts.
 */

import { createClient } from '@/lib/supabase/server'
import { describeAiError } from '@/lib/ai'
import {
  refinePost,
  revertPost,
  RefineInputError,
  RefineLimitError,
  RefineDailyLimitError,
} from '@/lib/refine-post'
import { MAX_INSTRUCTION_LENGTH } from '@/lib/refine'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const refineRequestSchema = z.object({
  contentId: z.string().uuid(),
  /** Either a preset id, free text, or neither when reverting. */
  presetId: z.string().max(64).optional(),
  instruction: z.string().max(MAX_INSTRUCTION_LENGTH).optional(),
  /** Put the post back to how it was generated. Ignores the two fields above. */
  revert: z.boolean().optional(),
})

function requestError(error: unknown) {
  if (error instanceof RefineInputError) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  if (error instanceof RefineLimitError) {
    return NextResponse.json(
      { error: error.message, limit: error.limit, used: error.used },
      { status: 429 }
    )
  }
  if (error instanceof RefineDailyLimitError) {
    return NextResponse.json(
      { error: error.message, limit: error.limit, scope: 'day' },
      { status: 429 }
    )
  }
  const info = describeAiError(error)
  console.error(`Refine error [${info.reason}]: ${info.logDetail}`)
  return NextResponse.json(
    { error: info.clientMessage, reason: info.reason },
    { status: info.status }
  )
}

async function parseRequest(request: NextRequest) {
  try {
    return { body: refineRequestSchema.parse(await request.json()), error: null }
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? (error.errors[0]?.message ?? 'Invalid request')
        : 'Invalid request'
    return { body: null, error: NextResponse.json({ error: message }, { status: 400 }) }
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = await parseRequest(request)
    if (parsed.error) return parsed.error
    const body = parsed.body!

    const result = body.revert
      ? await revertPost(supabase, user.id, body.contentId)
      : await refinePost(supabase, user.id, {
          contentId: body.contentId,
          presetId: body.presetId,
          instruction: body.instruction,
        })

    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    return requestError(error)
  }
}
