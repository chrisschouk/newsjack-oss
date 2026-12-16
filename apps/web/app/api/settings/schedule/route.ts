import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import {
  cancelScheduledPost,
  LISTABLE_POST_STATUSES,
  listPosts,
  PostLifecycleError,
  schedulePost,
} from '@/lib/post-lifecycle'

function lifecycleError(error: unknown): NextResponse {
  if (!(error instanceof PostLifecycleError)) {
    console.error('Post Lifecycle error:', error)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
  const status =
    error.kind === 'invalid'
      ? 400
      : error.kind === 'not-found'
        ? 404
        : error.kind === 'conflict'
          ? 409
          : 500
  return NextResponse.json({ error: error.message }, { status })
}

/**
 * Schedule queue API. Written for the browser-side MCP tools in
 * WebMCPProvider; now also the ScheduleControl on every post in the library,
 * which is the first time a person rather than an agent could reach it.
 *
 * GET /api/settings/schedule — list scheduled/draft/pending content
 * POST /api/settings/schedule — schedule, cancel, or mark as posted
 */

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const url = new URL(request.url)
    const status = url.searchParams.get('status') || 'scheduled'
    const limit = parseInt(url.searchParams.get('limit') || '20', 10)

    const allowedStatus = LISTABLE_POST_STATUSES.includes(
      status as (typeof LISTABLE_POST_STATUSES)[number]
    )
      ? (status as (typeof LISTABLE_POST_STATUSES)[number])
      : 'scheduled'
    const posts = await listPosts(supabase, user.id, { status: allowedStatus, limit })
    return NextResponse.json({ posts })
  } catch (err) {
    return lifecycleError(err)
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const body = await request.json()
    const { action } = body

    switch (action) {
      case 'schedule': {
        const post = await schedulePost(supabase, user.id, {
          postId: body.content_id,
          content: body.content,
          platform: body.platform,
          scheduledFor: body.scheduled_for,
          title: body.title,
          storyId: body.story_id,
          source: 'web',
        })
        return NextResponse.json({ post, success: true })
      }

      case 'cancel': {
        if (!body.content_id) {
          return NextResponse.json({ error: 'Missing content_id' }, { status: 400 })
        }
        const result = await cancelScheduledPost(supabase, user.id, body.content_id)
        return NextResponse.json({ success: true, ...result })
      }

      case 'mark_posted': {
        return NextResponse.json(
          { error: 'A Post becomes posted only after an acknowledged publish.' },
          { status: 400 }
        )
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
    }
  } catch (err) {
    return lifecycleError(err)
  }
}
