import { createClient } from '@/lib/supabase/server'
import { ROAST_POST_MAX_LENGTH, describeRoastError, type RoastPlatform } from '@/lib/roast'
import { NextRequest, NextResponse } from 'next/server'
import { RoastClaimError, RoastLimitError, roastPost } from '@/lib/roast-operation'
import { z } from 'zod'

const roastRequestSchema = z.object({
  post: z.string().trim().min(1, 'Missing post').max(ROAST_POST_MAX_LENGTH),
  platform: z.enum(['twitter', 'linkedin']),
})

function roastError(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? 'Invalid request' },
      { status: 400 }
    )
  }
  if (error instanceof RoastLimitError) {
    return NextResponse.json(
      { error: error.message, limit: error.limit, used: error.used },
      { status: 429 }
    )
  }
  if (error instanceof RoastClaimError) {
    return NextResponse.json({ error: error.message }, { status: 503 })
  }
  const info = describeRoastError(error)
  console.error('[roast] error:', info.logDetail)
  return NextResponse.json({ error: info.clientMessage }, { status: info.status })
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const { post, platform } = roastRequestSchema.parse(await request.json())

    const result = await roastPost(supabase, user.id, post, platform as RoastPlatform, 'web')

    return NextResponse.json({
      success: true,
      roast: result.roast,
      roastId: result.roastId,
      shareId: result.shareId ?? null,
      usage: result.usage,
    })
  } catch (error) {
    return roastError(error)
  }
}
