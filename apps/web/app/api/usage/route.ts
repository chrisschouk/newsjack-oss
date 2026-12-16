import { authenticateRequest, type RequestAuth } from '@/lib/supabase/request-user'
import { NextResponse } from 'next/server'
import { FREE_TIER_DAILY_ROASTS, fallbackDailyLimit } from '@/lib/tiers'

type ServerSupabase = NonNullable<RequestAuth['supabase']>

async function loadTier(supabase: ServerSupabase, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.tier ?? 'free'
}

async function loadUsage(supabase: ServerSupabase, userId: string) {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('daily_usage')
    .select('content_generated, roasts_used')
    .eq('user_id', userId)
    .eq('date', today)
    .maybeSingle()
  if (error) throw error
  return data
}

async function loadLimits(supabase: ServerSupabase, tier: string) {
  const { data, error } = await supabase
    .from('tier_limits')
    .select('stories_per_day, roasts_per_day')
    .eq('tier', tier)
    .maybeSingle()
  if (error) throw error
  return data
}

function presentedLimit(limit: number): number {
  return limit > 0 ? limit : 999
}

function usagePayload(
  tier: string,
  usage: Awaited<ReturnType<typeof loadUsage>>,
  limits: Awaited<ReturnType<typeof loadLimits>>
) {
  return {
    used: usage?.content_generated ?? 0,
    limit: presentedLimit(limits?.stories_per_day ?? fallbackDailyLimit()),
    tier,
    roasts: {
      used: usage?.roasts_used ?? 0,
      limit: presentedLimit(limits?.roasts_per_day ?? FREE_TIER_DAILY_ROASTS),
    },
  }
}

export async function GET(request: Request) {
  try {
    const { user, supabase } = await authenticateRequest(request)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const tier = await loadTier(supabase, user.id)
    const [usage, limits] = await Promise.all([
      loadUsage(supabase, user.id),
      loadLimits(supabase, tier),
    ])

    return NextResponse.json(usagePayload(tier, usage, limits))
  } catch (error) {
    console.error('Usage API error:', error)
    return NextResponse.json({ error: 'Failed to get usage' }, { status: 500 })
  }
}
