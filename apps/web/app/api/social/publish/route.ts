import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { publishContent, type PublishFailure } from '@/lib/social/publish'
import { serviceClient } from '@/lib/social/accounts'

/**
 * POST /api/social/publish — publish one approved draft to LinkedIn.
 *
 * This is the click at the end of "approve, then it posts". Nothing else in the
 * codebase publishes: the scheduler marks a post due and stops, so a draft
 * reaches a timeline only because a person pressed the button that calls this.
 *
 * The user's own session proves who is asking; the write runs through the
 * service role because the token columns are unreadable from a user session by
 * design.
 */

/** HTTP status per failure, so the client can tell "retry" from "fix something". */
const STATUS: Record<PublishFailure, number> = {
  'not-found': 404,
  'wrong-platform': 400,
  'already-posted': 409,
  'in-flight': 409,
  'not-connected': 412,
  'needs-reconnect': 412,
  'platform-error': 502,
  'recording-error': 500,
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }

  let contentId: unknown
  try {
    const body = await request.json()
    contentId = body?.content_id
  } catch {
    return NextResponse.json({ error: 'Expected a JSON body' }, { status: 400 })
  }

  if (typeof contentId !== 'string' || !contentId) {
    return NextResponse.json({ error: 'Missing content_id' }, { status: 400 })
  }

  try {
    const outcome = await publishContent({
      supabase: serviceClient(),
      userId: user.id,
      contentId,
    })

    if (outcome.ok) {
      return NextResponse.json({ success: true, url: outcome.url })
    }

    return NextResponse.json(
      {
        error: outcome.message,
        failure: outcome.failure,
        retryable: outcome.retryable ?? false,
        url: outcome.url,
      },
      { status: outcome.failure ? STATUS[outcome.failure] : 500 }
    )
  } catch (err) {
    console.error('[social/publish]', err)
    return NextResponse.json(
      { error: 'Publishing failed unexpectedly. The post was not sent.' },
      { status: 500 }
    )
  }
}
