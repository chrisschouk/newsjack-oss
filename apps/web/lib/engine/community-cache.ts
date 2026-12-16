// Community cache: persists raw community-source items so the cron can fetch
// on a slow cadence and the blend pass can read without refetching.
//
// The cache is service-role only (see the community_cache migration). These
// helpers keep the pure cache-key and TTL logic unit-testable
// without a live Supabase client.

import { toJson, type NewsjackSupabase } from '@/lib/database'

// How often the community lane refreshes; slower than the 5-minute RSS scan.
// 6 hours keeps Reddit's rate limit happy while staying fresh enough for the
// scoring blend to reflect live conversation.
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000

/** Build a stable cache key matching the DB lookup index. */
export function communityCacheKey(sourceKind: string, industry: string, cacheKey: string): string {
  return [sourceKind, industry, cacheKey].join(':')
}

/** Whether a cached_at stamp is still inside the TTL window. */
export function isFresh(cachedAt: string): boolean {
  const ts = new Date(cachedAt).getTime()
  if (isNaN(ts)) return false
  return Date.now() - ts < CACHE_TTL_MS
}

export type CommunityCacheClient = NewsjackSupabase

/** Insert a row into community_cache, replacing any same-key row. */
export async function writeCommunityCache(
  supabase: CommunityCacheClient,
  sourceKind: string,
  industry: string,
  cacheKey: string,
  payload: unknown
): Promise<void> {
  const { error: deleteError } = await supabase
    .from('community_cache')
    .delete()
    .eq('source_kind', sourceKind)
    .eq('industry_slug', industry)
    .eq('cache_key', cacheKey)
  if (deleteError) throw deleteError

  const { error: insertError } = await supabase.from('community_cache').insert({
    industry_slug: industry,
    source_kind: sourceKind,
    cache_key: cacheKey,
    payload: toJson(payload),
  })
  if (insertError) throw insertError
}

/** Read the freshest row for a source + industry + key; null when absent/stale. */
export async function readCommunityCache(
  supabase: CommunityCacheClient,
  sourceKind: string,
  industry: string,
  cacheKey: string
): Promise<unknown[] | null> {
  const { data, error } = await supabase
    .from('community_cache')
    .select('cached_at, payload')
    .eq('source_kind', sourceKind)
    .eq('industry_slug', industry)
    .eq('cache_key', cacheKey)
    .order('cached_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  if (!data || !isFresh(data.cached_at) || !Array.isArray(data.payload)) return null
  return data.payload
}
