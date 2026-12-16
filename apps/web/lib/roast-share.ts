/**
 * Server-side lookup for shared roast scorecards (/roast/[shareId]).
 * Uses the service role — post_roasts deliberately has no anon SELECT
 * policy so share links resolve here without exposing a listable table.
 */

import { createClient } from '@supabase/supabase-js'
import { parseRoastResponse, type RoastResult } from './roast'
import type { Database } from '@/lib/database.types'

export interface SharedRoast {
  platform: 'twitter' | 'linkedin'
  post: string
  overall_score: number
  roast: RoastResult
  created_at: string
}

export async function getSharedRoast(shareId: string): Promise<SharedRoast | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || !shareId || shareId.length > 64) return null

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { data } = await supabase
    .from('post_roasts')
    .select('platform, post, overall_score, roast, created_at')
    .eq('share_id', shareId)
    .maybeSingle()

  if (
    !data ||
    (data.platform !== 'twitter' && data.platform !== 'linkedin') ||
    data.overall_score === null
  ) {
    return null
  }

  try {
    return {
      platform: data.platform,
      post: data.post,
      overall_score: data.overall_score,
      roast: parseRoastResponse(JSON.stringify(data.roast)),
      created_at: data.created_at,
    }
  } catch {
    return null
  }
}
