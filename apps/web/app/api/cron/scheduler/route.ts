import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { NextResponse } from 'next/server'
import { requireCronAuth } from '@/lib/cron-auth'
import { releaseDuePosts } from '@/lib/post-lifecycle'

/**
 * Cron endpoint: check for scheduled posts whose time has come.
 *
 * Runs every 15 minutes via Vercel Cron. Finds every generated_content row with
 * status='scheduled' and scheduled_for <= now and moves it to 'ready', meaning
 * "due, waiting for you to approve it".
 *
 * This endpoint deliberately does not publish, even though the machinery to do
 * so now exists in lib/social. Posting is approve-then-send: a draft reaches a
 * timeline because a person pressed Publish on it, and a cron has nobody to ask.
 * The publish path is POST /api/social/publish and only a signed-in user's own
 * click reaches it.
 *
 * It was also absent from vercel.json until the publishing work went in, so in
 * production nothing ever left 'scheduled'. Adding the schedule there is what
 * makes this run at all.
 *
 * Protected by CRON_SECRET (same as the engine scan endpoint).
 */

export async function GET(request: Request) {
  const authError = requireCronAuth(request)
  if (authError) return authError

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    console.error('[scheduler] Missing Supabase credentials')
    return NextResponse.json({ error: 'Config error' }, { status: 500 })
  }

  const supabase = createClient<Database>(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

  try {
    const duePosts = await releaseDuePosts(supabase)

    if (duePosts.length === 0) {
      return NextResponse.json({ message: 'No due posts', processed: 0 })
    }

    console.log(`[scheduler] Marked ${duePosts.length} posts as ready`)

    return NextResponse.json({
      message: 'Scheduler run complete',
      processed: duePosts.length,
      posts: duePosts.map((p) => ({
        id: p.id,
        platform: p.platform,
        title: p.title?.slice(0, 60) || null,
      })),
    })
  } catch (err) {
    console.error('[scheduler] Error:', err)
    return NextResponse.json({ error: 'Scheduler failed' }, { status: 500 })
  }
}
