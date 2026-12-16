/** Public Roast My Post endpoint with database-owned anonymous limits. */

import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { toJson } from '@/lib/database'
import {
  ROAST_POST_MAX_LENGTH,
  buildRoastPrompt,
  describeRoastError,
  fetchBriefingTrendContext,
  runRoast,
  type RoastPlatform,
  type RoastResult,
} from '@/lib/roast'
import { PUBLIC_DAILY_ROASTS_PER_IP } from '@/lib/tiers'

const PER_IP_DAILY_LIMIT = PUBLIC_DAILY_ROASTS_PER_IP
const GLOBAL_DAILY_LIMIT = 200
const REWRITE_TEASER_LENGTH = 120

/**
 * How often the "still working" heartbeat fires while the editor call is in
 * flight. Measured directly against OpenRouter and against this route
 * running locally on 11 Sep 2026: response headers arrive in under 1.5s, but
 * the full completion (500 to 750 tokens on the configured DeepSeek Flash
 * model) regularly takes 20 to 33s to finish, because that is the model's
 * real generation throughput, not a retry or a cold start. That is normal
 * timing for this endpoint, not a fault case, and the free-roast page is
 * about to take paid ad traffic with no visibility into that wait at all.
 * This ticks real elapsed time on a real pending call, not a scripted
 * countdown, so it never claims progress we cannot see.
 */
const HEARTBEAT_MS = 4000

type ServiceClient = SupabaseClient<Database>

const requestSchema = z.object({
  post: z.string().trim().min(1, 'Missing post').max(ROAST_POST_MAX_LENGTH),
  platform: z.enum(['twitter', 'linkedin']),
})

class PublicRoastError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

function getServiceClient(): ServiceClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

function hashIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') ?? 'unknown'
  const firstHop = forwarded.split(',')[0].trim()
  const salt =
    process.env.ROAST_IP_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'newsjack-roast'
  return createHash('sha256').update(`${salt}:${firstHop}`).digest('hex').slice(0, 32)
}

async function claimAnonymousRoast(supabase: ServiceClient, ipHash: string): Promise<void> {
  const { data, error } = await supabase.rpc('claim_public_roast', {
    p_ip_hash: ipHash,
    p_per_ip_limit: PER_IP_DAILY_LIMIT,
    p_global_limit: GLOBAL_DAILY_LIMIT,
  })
  if (error) throw new PublicRoastError('The free roaster is unavailable.', 503)
  if (data === 'global_limit') {
    throw new PublicRoastError(
      'The free roaster is fully booked today. Sign up for account-based roasts.',
      429
    )
  }
  if (data === 'ip_limit') {
    throw new PublicRoastError("You've used today's free roasts. Sign up to keep going.", 429)
  }
  if (data !== 'ok') throw new PublicRoastError('The free roaster is unavailable.', 503)
}

/**
 * The stages a roast actually passes through server-side, in order. Sent to
 * the client as they really happen so the wait is never a single unexplained
 * spinner — see `streamRoast`. Not a fixed animation: each one is emitted
 * right after the await before it resolves.
 */
export type RoastStreamEvent =
  | { type: 'stage'; stage: 'news' | 'writing' }
  | { type: 'tick'; elapsedMs: number }
  | {
      type: 'result'
      success: true
      roast: RoastResult
      rewriteTruncated: boolean
      shareId: string | null
      watermark: string
    }
  | { type: 'error'; error: string }

function ndjson(event: RoastStreamEvent): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(event)}\n`)
}

async function saveRoast(
  supabase: ServiceClient,
  post: string,
  platform: RoastPlatform,
  roast: RoastResult,
  ipHash: string,
  shareId: string
): Promise<boolean> {
  const { error } = await supabase.from('post_roasts').insert({
    user_id: null,
    post,
    platform,
    overall_score: roast.overall_score,
    roast: toJson(roast),
    source: 'public',
    ip_hash: ipHash,
    share_id: shareId,
  })
  if (!error) return true
  console.error('[roast/public] save failed:', error)
  return false
}

function teaserFor(rewrite: string): { text: string; truncated: boolean } {
  const truncated = rewrite.length > REWRITE_TEASER_LENGTH
  return {
    text: truncated ? `${rewrite.slice(0, REWRITE_TEASER_LENGTH).trimEnd()}…` : rewrite,
    truncated,
  }
}

function roastError(error: unknown) {
  if (error instanceof PublicRoastError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? 'Invalid request' },
      { status: 400 }
    )
  }
  const info = describeRoastError(error)
  console.error('[roast/public] error:', info.logDetail)
  return NextResponse.json({ error: info.clientMessage }, { status: info.status })
}

/**
 * Runs the roast and streams real progress to the client as newline-delimited
 * JSON, ending in one `result` (or `error`) event carrying exactly the payload
 * the non-streaming version used to return in one shot.
 *
 * This only covers the part of the request that can actually take a while.
 * Input validation and the daily-allowance claim happen before this is called
 * and still return a plain JSON error with the right HTTP status — see POST
 * below — because those fail fast and a client should get a normal status
 * code for them. Once we are inside the stream the HTTP status is already
 * committed to 200, so a failure here can only be signalled inside the body.
 */
function streamRoast(
  supabase: ServiceClient,
  post: string,
  platform: RoastPlatform,
  ipHash: string
): Response {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let heartbeat: ReturnType<typeof setInterval> | undefined
      try {
        controller.enqueue(ndjson({ type: 'stage', stage: 'news' }))
        const stories = await fetchBriefingTrendContext()
        const { system, user } = buildRoastPrompt(post, platform, stories)

        controller.enqueue(ndjson({ type: 'stage', stage: 'writing' }))
        const writingStartedAt = Date.now()
        heartbeat = setInterval(() => {
          controller.enqueue(ndjson({ type: 'tick', elapsedMs: Date.now() - writingStartedAt }))
        }, HEARTBEAT_MS)

        const roast = await runRoast(system, user)
        clearInterval(heartbeat)

        const shareId = randomBytes(9).toString('base64url')
        const saved = await saveRoast(supabase, post, platform, roast, ipHash, shareId)
        const rewrite = teaserFor(roast.rewrite ?? '')

        controller.enqueue(
          ndjson({
            type: 'result',
            success: true,
            roast: { ...roast, rewrite: rewrite.text },
            rewriteTruncated: rewrite.truncated,
            shareId: saved ? shareId : null,
            watermark: 'Scored by newsjack.cc/roast',
          })
        )
      } catch (error) {
        if (heartbeat) clearInterval(heartbeat)
        const info = describeRoastError(error)
        console.error('[roast/public] error:', info.logDetail)
        controller.enqueue(ndjson({ type: 'error', error: info.clientMessage }))
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}

export async function POST(request: NextRequest) {
  try {
    const { post, platform } = requestSchema.parse(await request.json())
    const supabase = getServiceClient()
    if (!supabase) throw new PublicRoastError('Service unavailable', 503)

    const ipHash = hashIp(request)
    await claimAnonymousRoast(supabase, ipHash)

    return streamRoast(supabase, post, platform, ipHash)
  } catch (error) {
    return roastError(error)
  }
}
