import { createHash } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Memory of articles the scorer has already turned down.
 *
 * The scan runs every five minutes and used to skip only articles it had
 * stored. Anything that scored too low was scored again on every pass while
 * its feed still carried it: about 70,500 model calls a day for four users on
 * 13 Dec 2026. See supabase/migrations/20261213000000_scan_rejections.sql.
 *
 * Both directions fail open. If the read fails the scan scores as it did
 * before, and if the write fails the next pass scores again. Neither can stop
 * a story from being stored; at worst they cost what the old scan cost.
 */

/** How long a rejection is trusted. Matches how long stories are kept. */
export const REJECTION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface Rejection {
  url: string
  industry_slug: string
  focus_key: string
  relevance: number
  scored_at: string
}

/** The focus as stored: a hash, so users' own words never land in this table. */
export function focusKey(focus: string | null | undefined): string {
  return createHash('sha256')
    .update((focus ?? '').trim())
    .digest('hex')
}

function rejectionId(url: string, key: string): string {
  return `${url}\u0000${key}`
}

/** A set of (url, focus) pairs already rejected for one industry. */
export class RejectionSet {
  private readonly ids: Set<string>

  constructor(rows: Array<{ url: string; focus_key: string }> = []) {
    this.ids = new Set(rows.map((row) => rejectionId(row.url, row.focus_key)))
  }

  has(url: string, focus: string): boolean {
    return this.ids.has(rejectionId(url, focusKey(focus)))
  }
}

/** Rejections still in date for these links, in one query. Empty on any error. */
export async function loadRejections(
  supabase: SupabaseClient,
  industry: string,
  links: string[],
  now: number = Date.now()
): Promise<RejectionSet> {
  if (links.length === 0) return new RejectionSet()
  const since = new Date(now - REJECTION_TTL_MS).toISOString()
  const { data, error } = await supabase
    .from('scan_rejections')
    .select('url, focus_key')
    .eq('industry_slug', industry)
    .in('url', links)
    .gte('scored_at', since)
  if (error) {
    console.error(`Rejection lookup failed for ${industry}, scoring without it:`, error)
    return new RejectionSet()
  }
  return new RejectionSet((data ?? []) as Array<{ url: string; focus_key: string }>)
}

export function rejectionRow(
  url: string,
  industry: string,
  focus: string,
  relevance: number,
  now: number = Date.now()
): Rejection {
  return {
    url,
    industry_slug: industry,
    focus_key: focusKey(focus),
    relevance,
    scored_at: new Date(now).toISOString(),
  }
}

/** Remember these rejections. Logs and carries on if the write fails. */
export async function recordRejections(supabase: SupabaseClient, rows: Rejection[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await supabase
    .from('scan_rejections')
    .upsert(rows, { onConflict: 'url,industry_slug,focus_key' })
  if (error) console.error('Could not record scan rejections:', error)
}
