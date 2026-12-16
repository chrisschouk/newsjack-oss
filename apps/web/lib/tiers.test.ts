import { describe, it, expect } from 'vitest'
import {
  CLAIM_REFUSED,
  FREE_TIER_DAILY_LIMIT,
  FREE_TIER_DAILY_ROASTS,
  claimWasRefused,
  fallbackDailyLimit,
} from './tiers'
import { isOverDailyLimit } from '@/app/api/generate/helpers'

describe('free tier daily allowance', () => {
  it('is one a day', () => {
    // Matches supabase/migrations/20260830010000_free_tier_one_a_day.sql. If the
    // migration and this constant disagree, the dashboard meter promises an
    // allowance the generate endpoint refuses.
    expect(FREE_TIER_DAILY_LIMIT).toBe(1)
  })

  it('falls back to the cheapest plan, never to a more generous one', () => {
    // The fallback fires when tier_limits cannot be read. Erring generous there
    // means an outage silently upgrades every user on the platform.
    expect(fallbackDailyLimit()).toBe(FREE_TIER_DAILY_LIMIT)
  })

  it('blocks a free user on their second generation of the day', () => {
    expect(isOverDailyLimit(0, FREE_TIER_DAILY_LIMIT)).toBe(false)
    expect(isOverDailyLimit(1, FREE_TIER_DAILY_LIMIT)).toBe(true)
  })

  it('still treats an unlimited tier as unlimited', () => {
    // Pro and Agency store 999999 rather than a sentinel; isOverDailyLimit also
    // treats any non-positive limit as unlimited. The fallback change must not
    // make either finite.
    expect(isOverDailyLimit(9999, 999999)).toBe(false)
    expect(isOverDailyLimit(9999, -1)).toBe(false)
  })
})

describe('roast allowance', () => {
  it('gives the free tier more roasts than generations', () => {
    // A roast is the shop window: the homepage invites people to roast a post
    // before signing up, so the signed-in roaster must not be stingier than the
    // anonymous one.
    expect(FREE_TIER_DAILY_ROASTS).toBeGreaterThan(FREE_TIER_DAILY_LIMIT)
  })

  it('reads a spent allowance as refused', () => {
    expect(claimWasRefused(CLAIM_REFUSED)).toBe(true)
    expect(claimWasRefused(-1)).toBe(true)
  })

  it('reads a successful claim as allowed, including the first of the day', () => {
    expect(claimWasRefused(1)).toBe(false)
    expect(claimWasRefused(3)).toBe(false)
    // 0 cannot occur (the function returns the post-increment count) but it is
    // not a refusal, and treating it as one would silently block a roast.
    expect(claimWasRefused(0)).toBe(false)
  })

  it('treats a malformed RPC response as refused, never as unlimited', () => {
    for (const bad of [null, undefined, 'nope', {}, NaN]) {
      expect(claimWasRefused(bad), String(bad)).toBe(true)
    }
  })
})
