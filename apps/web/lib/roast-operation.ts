import { randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  buildRoastPrompt,
  fetchTrendContext,
  runRoast,
  type RoastCompletion,
  type RoastPlatform,
  type RoastResult,
} from '@/lib/roast'
import { claimWasRefused, FREE_TIER_DAILY_ROASTS } from '@/lib/tiers'

export class RoastClaimError extends Error {
  constructor() {
    super('Could not start the roast. Try again.')
    this.name = 'RoastClaimError'
  }
}

export class RoastLimitError extends Error {
  constructor(
    readonly limit: number,
    readonly used: number
  ) {
    super(`You have used today's ${limit} roasts. The allowance resets at midnight.`)
    this.name = 'RoastLimitError'
  }
}

export interface RoastOperationResult {
  roast: RoastResult
  roastId?: string
  shareId?: string
  usage: { used: number; limit: number; tier: string }
}

export interface RoastOperationDeps {
  claimRoast?: (userId: string) => Promise<number>
  loadTrendContext?: typeof fetchTrendContext
  complete?: RoastCompletion
  shareId?: () => string
}

async function claimDailyRoast(
  supabase: SupabaseClient,
  userId: string,
  claimOverride?: (userId: string) => Promise<number>
): Promise<number> {
  const claim =
    claimOverride ??
    (async () => {
      const { data, error } = await supabase.rpc('claim_roast')
      if (error) throw error
      return typeof data === 'number' ? data : -1
    })

  try {
    return await claim(userId)
  } catch (error) {
    console.error('[roast] could not claim a daily roast:', error)
    throw new RoastClaimError()
  }
}

async function loadRoastAllowance(
  supabase: SupabaseClient,
  userId: string
): Promise<{ tier: string; limit: number }> {
  const { data: subscription, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle()
  if (subscriptionError) throw subscriptionError
  const tier = subscription?.tier ?? 'free'

  const { data: tierLimit, error: limitError } = await supabase
    .from('tier_limits')
    .select('roasts_per_day')
    .eq('tier', tier)
    .single()
  if (limitError) throw limitError
  return { tier, limit: tierLimit?.roasts_per_day ?? FREE_TIER_DAILY_ROASTS }
}

async function saveRoast(
  supabase: SupabaseClient,
  values: {
    userId: string
    post: string
    platform: RoastPlatform
    roast: RoastResult
    source: 'web' | 'agent'
    shareId: string
  }
): Promise<string | undefined> {
  const { data, error } = await supabase
    .from('post_roasts')
    .insert({
      user_id: values.userId,
      post: values.post,
      platform: values.platform,
      overall_score: values.roast.overall_score,
      roast: values.roast,
      source: values.source,
      share_id: values.shareId,
    })
    .select('id')
    .single()

  if (error) console.error('[roast] could not save the completed roast:', error)
  return data?.id
}

/** The authenticated, allowance-aware operation for one editorial roast. */
export async function roastPost(
  supabase: SupabaseClient,
  userId: string,
  post: string,
  platform: RoastPlatform,
  source: 'web' | 'agent',
  deps: RoastOperationDeps = {}
): Promise<RoastOperationResult> {
  const used = await claimDailyRoast(supabase, userId, deps.claimRoast)
  const { tier, limit } = await loadRoastAllowance(supabase, userId)
  if (claimWasRefused(used)) throw new RoastLimitError(limit, limit)

  const trimmedPost = post.trim()
  const loadTrendContext = deps.loadTrendContext ?? fetchTrendContext
  const trendStories = await loadTrendContext(supabase, userId)
  const prompt = buildRoastPrompt(trimmedPost, platform, trendStories)
  const roast = await runRoast(prompt.system, prompt.user, deps.complete)
  const createShareId = deps.shareId ?? (() => randomBytes(9).toString('base64url'))
  const shareId = createShareId()
  const roastId = await saveRoast(supabase, {
    userId,
    post: trimmedPost,
    platform,
    roast,
    source,
    shareId,
  })

  return {
    roast,
    roastId,
    shareId: roastId ? shareId : undefined,
    usage: { used, limit, tier },
  }
}
