import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { NextResponse } from 'next/server'
import { requireCronAuth } from '@/lib/cron-auth'
import { REJECTION_TTL_MS } from '@/lib/engine/scan-rejections'

export async function GET(request: Request) {
  const authError = requireCronAuth(request)
  if (authError) return authError

  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  try {
    // Delete stories older than 7 days
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    const { error } = await supabase.from('stories').delete().lt('detected_at', cutoff)

    if (error) {
      console.error('Cleanup error:', error)
      return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 })
    }

    // Also clean up old processed webhook events (older than 30 days).
    // Best-effort: log any error but don't fail the overall cleanup.
    const webhookCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const { error: webhookCleanupError } = await supabase
      .from('processed_webhook_events')
      .delete()
      .lt('processed_at', webhookCutoff)

    if (webhookCleanupError) {
      console.error('Webhook events cleanup error:', webhookCleanupError)
    }

    // Expired scan rejections. The scan already ignores rows past the window;
    // this only keeps the table small. Best-effort, like the webhook cleanup.
    const rejectionCutoff = new Date(Date.now() - REJECTION_TTL_MS).toISOString()
    const { error: rejectionCleanupError } = await supabase
      .from('scan_rejections')
      .delete()
      .lt('scored_at', rejectionCutoff)

    if (rejectionCleanupError) {
      console.error('Scan rejections cleanup error:', rejectionCleanupError)
    }

    return NextResponse.json({
      message: 'Cleanup complete',
    })
  } catch (error) {
    console.error('Cleanup error:', error)
    return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 })
  }
}
