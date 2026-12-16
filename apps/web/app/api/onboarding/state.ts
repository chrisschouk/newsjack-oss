/**
 * Reading and writing the first-run state.
 *
 * Split from the route so the awkward parts — a column that may not exist yet,
 * and an update that can silently match nothing — are testable on their own and
 * the handler stays a handler.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { UNKNOWN_SIGNALS, type OnboardingSignals } from '@/lib/domain/onboarding'

/** How many stories step 4 offers to choose from. */
export const STORY_CHOICES = 5

export interface OnboardingStory {
  id: string
  title: string
  summary: string | null
  url: string | null
  source_name: string | null
  relevance_score: number | null
}

export interface OnboardingState {
  signals: OnboardingSignals
  industries: string[]
  focus: string | null
  stories: OnboardingStory[]
}

/**
 * `profiles.onboarded_at`, or the string 'unknown' when the column is not there.
 *
 * Vercel ships code on merge and the database is not part of that deploy, so
 * between the two this select errors. `lib/engine/scan.ts:37-44` hit the same
 * hazard with `user_industries.focus` and solved it the same way. Reading the
 * failure as "unknown" makes `needsOnboarding` false, so the dashboard renders
 * normally rather than redirecting on a guess.
 */
async function readOnboardedAt(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null | 'unknown'> {
  const { data, error } = await supabase
    .from('profiles')
    .select('onboarded_at')
    .eq('id', userId)
    .maybeSingle()

  if (error) return 'unknown'
  return (data?.onboarded_at as string | null) ?? null
}

/**
 * Everything the flow needs about one account, in one round trip's worth of
 * parallel reads.
 *
 * `hasStories` and `hasDraft` are row-existence checks rather than
 * `last_manual_scan_at`; the reasons are written down in
 * `lib/domain/onboarding.ts`. `head: true` asks the database for the count and
 * none of the rows.
 */
export async function readOnboardingState(
  supabase: SupabaseClient,
  userId: string
): Promise<OnboardingState> {
  const [onboardedAt, industriesRes, storiesRes, draftsRes] = await Promise.all([
    readOnboardedAt(supabase, userId),
    supabase
      .from('user_industries')
      .select('industry_slug, focus')
      .eq('user_id', userId)
      .eq('is_active', true),
    supabase
      .from('stories')
      .select('id, title, summary, url, source_name, relevance_score')
      .eq('user_id', userId)
      .order('relevance_score', { ascending: false, nullsFirst: false })
      .limit(STORY_CHOICES),
    supabase
      .from('generated_content')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
  ])

  const industryRows = industriesRes.data ?? []
  const stories = (storiesRes.data ?? []) as OnboardingStory[]

  if (onboardedAt === 'unknown') {
    return { signals: UNKNOWN_SIGNALS, industries: [], focus: null, stories: [] }
  }

  return {
    signals: {
      onboardedAt,
      hasActiveIndustry: industryRows.length > 0,
      hasStories: stories.length > 0,
      hasDraft: (draftsRes.count ?? 0) > 0,
    },
    industries: industryRows.map((r) => r.industry_slug as string),
    // One industry on the free tier, and the flow only ever asks about the
    // first, so the focus shown is the first industry's.
    focus: (industryRows[0]?.focus as string | null) ?? null,
    stories,
  }
}

/**
 * Stamp the first run as finished.
 *
 * Counted rather than trusted. `profiles` has SELECT and UPDATE policies for
 * the owner and no INSERT policy, so rows exist only because the
 * `handle_new_user` trigger made them. An update against a row that is somehow
 * missing matches nothing and returns no error, which would report a completed
 * onboarding that was never recorded, and send the user round again on their
 * next visit. `actions.ts:141-144` counts for the same reason.
 */
export async function markOnboarded(
  supabase: SupabaseClient,
  userId: string
): Promise<{ success: true } | { error: string }> {
  const { count, error } = await supabase
    .from('profiles')
    .update({ onboarded_at: new Date().toISOString() }, { count: 'exact' })
    .eq('id', userId)
    .is('onboarded_at', null)
    .select('id')

  if (error) return { error: 'Could not save your progress. Try again.' }

  // Zero rows is the already-finished case as well as the missing-row one.
  // Finishing twice is not a failure, so only a genuine absence is reported,
  // and the caller cannot tell the difference in a way that matters.
  if ((count ?? 0) === 0) {
    const { data } = await supabase.from('profiles').select('onboarded_at').eq('id', userId).maybeSingle()
    if (!data) return { error: 'Could not save your progress. Try again.' }
  }

  return { success: true }
}
