'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { MAX_FOCUS_LENGTH } from '@/lib/focus'

const PAID_TIERS = ['creator', 'pro', 'agency']
const keywordSchema = z.string().trim().min(1).max(50)

const focusSchema = z.string().trim().max(MAX_FOCUS_LENGTH)

export async function saveIndustries(industryIds: string[]) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated' }
  }

  // This action replaces the whole set rather than diffing it, so read the
  // existing focus text first. Without this, changing which industries you
  // follow silently wipes the beat description on the ones you kept.
  const { data: existing } = await supabase
    .from('user_industries')
    .select('industry_slug, focus')
    .eq('user_id', user.id)

  const focusBySlug = new Map<string, string | null>(
    (existing ?? []).map((row) => [row.industry_slug, row.focus ?? null])
  )

  // Delete existing industries
  const { error: deleteError } = await supabase
    .from('user_industries')
    .delete()
    .eq('user_id', user.id)

  if (deleteError) {
    return { error: 'Failed to update industries' }
  }

  // Insert new industries
  if (industryIds.length > 0) {
    const { error: insertError } = await supabase.from('user_industries').insert(
      industryIds.map((id) => ({
        user_id: user.id,
        industry_slug: id,
        is_active: true,
        focus: focusBySlug.get(id) ?? null,
      }))
    )

    if (insertError) {
      return { error: 'Failed to save industries' }
    }
  }

  revalidatePath('/dashboard/settings/sources')
  revalidatePath('/dashboard/stories')
  return { success: true }
}

export async function getIndustries() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated', industries: [] }
  }

  const { data, error } = await supabase
    .from('user_industries')
    .select('industry_slug')
    .eq('user_id', user.id)
    .eq('is_active', true)

  if (error) {
    return { error: 'Failed to load industries', industries: [] }
  }

  return {
    industries: data?.map((d) => d.industry_slug) || [],
    success: true,
  }
}

export async function getIndustryFocus() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { focus: {} as Record<string, string> }
  }

  const { data, error } = await supabase
    .from('user_industries')
    .select('industry_slug, focus')
    .eq('user_id', user.id)
    .eq('is_active', true)

  if (error) {
    return { error: 'Failed to load focus', focus: {} as Record<string, string> }
  }

  const focus: Record<string, string> = {}
  for (const row of data ?? []) {
    if (row.focus) focus[row.industry_slug] = row.focus
  }

  return { focus, success: true }
}

// Deliberately not gated behind a paid tier, unlike custom keywords. Focus is
// what makes the feed worth reading at all; charging for it would mean the free
// experience is the noisy one, which is the wrong thing to demonstrate.
export async function saveIndustryFocus(industrySlug: string, focus: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated' }
  }

  const parsed = focusSchema.safeParse(focus)
  if (!parsed.success) {
    return { error: `Focus must be ${MAX_FOCUS_LENGTH} characters or fewer` }
  }

  const value = parsed.data.length > 0 ? parsed.data : null

  const { error, count } = await supabase
    .from('user_industries')
    .update({ focus: value }, { count: 'exact' })
    .eq('user_id', user.id)
    .eq('industry_slug', industrySlug)

  if (error) {
    return { error: 'Failed to save focus' }
  }

  // Guards against a slug the user does not actually follow reporting success.
  if (count === 0) {
    return { error: 'You are not following that category' }
  }

  revalidatePath('/dashboard/settings/sources')
  revalidatePath('/dashboard/stories')
  return { success: true }
}

export async function getKeywords() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { keywords: [] }
  }

  const { data, error } = await supabase
    .from('user_keywords')
    .select('keyword')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  if (error) {
    return { error: 'Failed to load keywords', keywords: [] }
  }

  return {
    keywords: data?.map((d) => d.keyword) || [],
    success: true,
  }
}

function cleanKeywords(keywords: string[]): string[] {
  const seen = new Set<string>()
  const cleaned: string[] = []
  for (const raw of keywords) {
    const parsed = keywordSchema.safeParse(raw)
    if (!parsed.success) continue
    const key = parsed.data.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    cleaned.push(parsed.data)
  }
  return cleaned
}

export async function saveKeywords(keywords: string[]) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated' }
  }

  const { data: subscription, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', user.id)
    .maybeSingle()

  if (subscriptionError) return { error: 'Could not check your plan' }

  if (!PAID_TIERS.includes(subscription?.tier || 'free')) {
    return { error: 'Custom keywords require a Creator plan or above' }
  }

  const cleaned = cleanKeywords(keywords)
  if (cleaned.length > 25) {
    return { error: 'You can save up to 25 keywords' }
  }

  const { error } = await supabase.rpc('replace_user_keywords', { p_keywords: cleaned })
  if (error) return { error: 'Failed to save keywords' }

  revalidatePath('/dashboard/settings/sources')
  return { success: true }
}

export async function getSubscriptionLimit() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { limit: 1, tier: 'free' }
  }

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', user.id)
    .single()

  const tier = subscription?.tier || 'free'

  const { data: limits } = await supabase
    .from('tier_limits')
    .select('industries_limit')
    .eq('tier', tier)
    .single()

  return {
    limit: limits?.industries_limit || 1,
    tier,
  }
}
