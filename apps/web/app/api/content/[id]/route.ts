/**
 * PATCH /api/content/[id] — save a post the user has edited by hand.
 *
 * Thin HTTP adapter, the same shape as /api/generate/refine: auth, parse,
 * delegate, respond. The reads, the checks and the write live in
 * lib/edit-post.ts, including the thing this endpoint is careful not to do —
 * it saves the text exactly as sent and never rewrites a word of it.
 *
 * The first PATCH handler in the app. It exists because until now the only way
 * to change one word of a post was to regenerate it or spend a refine on a
 * model rewrite, and on the free tier that is one generation for the whole day.
 */

import { createClient } from '@/lib/supabase/server'
import { editPost, EditInputError, EditNotFoundError } from '@/lib/edit-post'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

/**
 * An outer bound on the request, not the product rule. The real ceiling is per
 * platform and lives in lib/edit-post.ts, where it can say which platform and
 * what the limit is; this one only stops a body nobody could have typed from
 * reaching the database.
 */
const MAX_REQUEST_CHARS = 20000

const editRequestSchema = z.object({
  content: z.string().max(MAX_REQUEST_CHARS, 'That post is far too long to save.'),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 })
    }

    let body: z.infer<typeof editRequestSchema>
    try {
      body = editRequestSchema.parse(await request.json())
    } catch (err) {
      const message =
        err instanceof z.ZodError ? err.errors[0]?.message || 'Invalid request' : 'Invalid request'
      return NextResponse.json({ error: message }, { status: 400 })
    }

    const result = await editPost(supabase, user.id, { contentId: id, content: body.content })

    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    if (error instanceof EditNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 })
    }
    if (error instanceof EditInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    // Nothing here calls a model, so there is no provider outage to map. An
    // error reaching this line is ours.
    console.error('Edit error:', error)
    return NextResponse.json({ error: 'Could not save your changes. Try again.' }, { status: 500 })
  }
}
