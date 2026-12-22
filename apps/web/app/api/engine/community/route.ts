import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { fetchCommunityItems } from '@/lib/engine/community'
import { writeCommunityCache } from '@/lib/engine/community-cache'
import { planCommunityMerge, unheldInserts } from '@/lib/engine/community-merge'
import type { CommunityInsert, CommunityMatch, ExistingStory } from '@/lib/engine/community-merge'
import { blendRelevance } from '@/lib/engine/community-scoring'
import { normalisePublicationDate } from '@/lib/engine/policy'
import { insertStories } from '@/lib/engine/story-insert'
import { requireCronAuth } from '@/lib/cron-auth'
import type { Database, Json } from '@/lib/database.types'
import type { NewsjackSupabase } from '@/lib/database'

export const runtime = 'nodejs'

type IndustryOutcome = { cached: number; blended: number; inserted: number }
type IndustryFailure = { industry: string; message: string }

// The community lane runs on a slower cadence than the 5-minute RSS scan
// (registration lives in apps/web/vercel.json). It is service-role only and
// never user-invocable: the interactive Refresh stays a POST on /api/engine/
// scan while this route is a GET guarded by CRON_SECRET.
export async function GET(request: Request) {
  const authError = requireCronAuth(request)
  if (authError) return authError

  let supabase: NewsjackSupabase
  let industryList: string[]
  try {
    supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    industryList = await activeIndustries(supabase)
  } catch (error) {
    console.error('Community cron error:', error)
    return NextResponse.json({ error: 'Community scan failed' }, { status: 500 })
  }

  const totals: IndustryOutcome = { cached: 0, blended: 0, inserted: 0 }
  const failures: IndustryFailure[] = []
  for (const industry of industryList) {
    try {
      const outcome = await scanIndustry(supabase, industry)
      totals.cached += outcome.cached
      totals.blended += outcome.blended
      totals.inserted += outcome.inserted
    } catch (error) {
      // One industry's fault must not silence the rest. Until 6 Sep 2026 a
      // single duplicate URL in whichever industry ran first aborted the whole
      // run, and nothing after it was fetched: three of the four runs the log
      // held that day died that way.
      console.error(`Community cron error (${industry}):`, error)
      failures.push({ industry, message: error instanceof Error ? error.message : String(error) })
    }
  }

  // Still a 500 when anything failed, so the fault stays visible in the cron
  // log and to `pnpm check route-health`. The counts say what did land.
  return NextResponse.json(
    { industries: industryList, ...totals, failures },
    { status: failures.length > 0 ? 500 : 200 }
  )
}

async function activeIndustries(supabase: NewsjackSupabase): Promise<string[]> {
  const { data, error } = await supabase
    .from('user_industries')
    .select('industry_slug')
    .eq('is_active', true)
  if (error) throw error
  return Array.from(new Set((data ?? []).map((r) => r.industry_slug)))
}

async function scanIndustry(
  supabase: NewsjackSupabase,
  industry: string
): Promise<IndustryOutcome> {
  const items = await fetchCommunityItems(industry)

  // Cache the raw payload so the blend can re-read without refetching.
  await writeCommunityCache(supabase, 'reddit', industry, industry, items)

  const industryUserIds = await activeUserIdsFor(supabase, industry)
  const applied = await applyMergeForIndustry(supabase, industry, items, industryUserIds)
  return { cached: items.length, ...applied }
}

function jsonObject(value: Json | null): { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

/**
 * Community heat is public, so it lifts the unboosted score as well. Only
 * stories a reader's keywords boosted carry one (see scan.ts storyRows).
 */
function amplifiedBase({ story, heat }: CommunityMatch): { base_relevance?: number } {
  const base = story.metadata?.base_relevance
  if (typeof base !== 'number') return {}
  return { base_relevance: Math.max(base, Number(blendRelevance(base, heat).toFixed(2))) }
}

async function applyMergeForIndustry(
  supabase: NewsjackSupabase,
  industry: string,
  items: Awaited<ReturnType<typeof fetchCommunityItems>>,
  activeUserIds: string[]
): Promise<{ blended: number; inserted: number }> {
  if (items.length === 0) return { blended: 0, inserted: 0 }

  // Existing stories in this industry that could be amplified or matched. The
  // window is the most recent 500: community threads are about this week, and
  // an unordered window over a seven-thousand-row table matched at random.
  const { data: storyRows, error: storiesError } = await supabase
    .from('stories')
    .select('id, title, user_id, relevance_score, detected_at, metadata, url')
    .eq('metadata->>industry', industry)
    .order('detected_at', { ascending: false })
    .limit(500)
  if (storiesError) throw storiesError

  const existing: ExistingStory[] = (storyRows ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    relevance_score: Number(r.relevance_score ?? 0),
    metadata: jsonObject(r.metadata),
    url: r.url ?? undefined,
  }))

  const plan = planCommunityMerge(items, existing)

  // Amplify matched stories: raise relevance_score toward the blended value.
  // Merge into the existing metadata rather than replacing it, otherwise the
  // industry key is dropped and the next pass can no longer re-match the story
  // (it silently becomes invisible to the metadata->>industry filter).
  for (const match of plan.matches) {
    const blendedScore = Math.min(1, Number(match.blendedScore.toFixed(2)))
    // A community match should never lower a story that the RSS pass already
    // rated. Amplify only ever raises toward the blend; a quiet thread with
    // near-zero heat must not knock a strong story out of the briefings floor.
    const elevated = Math.max(blendedScore, match.story.relevance_score)
    const mergedMetadata = {
      ...(match.story.metadata ?? {}),
      ...amplifiedBase(match),
      community_heat: Number(match.heat.toFixed(2)),
      community_sources: [match.item.sourceLabel],
    }
    const { error } = await supabase
      .from('stories')
      .update({
        relevance_score: elevated,
        metadata: mergedMetadata,
      })
      .eq('id', match.storyId)
    if (error) throw error
  }

  // Insert genuinely new community-only rows. The story is owned by whoever
  // has the industry; to keep it simple and within the existing per-user
  // story shape, we attach the inserts to the first active user.
  const firstUserId = activeUserIds[0]
  if (!firstUserId || plan.inserts.length === 0) {
    return { blended: plan.matches.length, inserted: 0 }
  }
  const held = await heldUrls(supabase, firstUserId, plan.inserts)
  const rows = unheldInserts(plan.inserts, held).map((ins) =>
    communityRow(ins, firstUserId, industry)
  )
  const inserted = await insertStories(supabase, rows, `community/${industry}`)
  return { blended: plan.matches.length, inserted }
}

/** Which of the planned URLs this owner already holds, whether or not the match window saw them. */
async function heldUrls(
  supabase: NewsjackSupabase,
  userId: string,
  inserts: CommunityInsert[]
): Promise<Set<string>> {
  const urls = Array.from(new Set(inserts.map((ins) => ins.url)))
  const { data, error } = await supabase
    .from('stories')
    .select('url')
    .eq('user_id', userId)
    .in('url', urls)
  if (error) throw error
  return new Set((data ?? []).map((r) => r.url).filter((url): url is string => Boolean(url)))
}

function communityRow(ins: CommunityInsert, userId: string, industry: string) {
  return {
    user_id: userId,
    title: ins.title,
    summary: '',
    url: ins.url,
    source_name: ins.sourceLabel,
    relevance_score: Number(ins.blendedScore.toFixed(2)),
    urgency: 'medium',
    status: 'new',
    // A thread's timestamp is feed data. Clamped like the RSS scan clamps
    // pubDate, so a future date cannot sit at the top of every feed.
    detected_at: normalisePublicationDate(ins.publishedAt),
    metadata: {
      industry,
      community_heat: Number(ins.heat.toFixed(2)),
      community: true,
    },
  }
}

async function activeUserIdsFor(supabase: NewsjackSupabase, industry: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('user_industries')
    .select('user_id')
    .eq('industry_slug', industry)
    .eq('is_active', true)
    .limit(50)
  if (error) throw error
  return (data ?? []).map((r) => r.user_id)
}
