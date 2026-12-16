/**
 * The free tier's daily generation allowance, in one place.
 *
 * `tier_limits` is the source of truth and every call site reads it. This is
 * only the fallback for when that read fails or the row is missing, and it
 * existed as a bare `|| 3` copy-pasted into four files: lib/generate.ts (which
 * enforces the cap), api/usage and dashboard/page (which display it), and
 * api/roast. Four copies of a number that has to agree is how a display starts
 * promising an allowance the enforcement will not honour.
 *
 * It mirrors the FREE tier deliberately. A failed lookup should never hand
 * someone more than the cheapest plan gives; erring generous here means an
 * outage quietly upgrades every user.
 *
 * Keep in step with `supabase/migrations/20260830010000_free_tier_one_a_day.sql`.
 */
export const FREE_TIER_DAILY_LIMIT = 1

/**
 * The allowance to apply when `tier_limits` could not be read.
 *
 * A function rather than a bare constant so the call sites read as a decision
 * ("fall back") instead of an arbitrary number, and so the reasoning lives with
 * the value.
 */
export function fallbackDailyLimit(): number {
  return FREE_TIER_DAILY_LIMIT
}

/**
 * The free tier's daily roast allowance.
 *
 * Roasts are counted separately from generations (`daily_usage.roasts_used`,
 * `tier_limits.roasts_per_day`). They were the same counter until the free tier
 * dropped to one a day, at which point a free user got a single action for the
 * whole day, a generation or a roast, while the homepage invites them to roast
 * a post as the first thing they do.
 *
 * Three rather than one because a roast is a cheaper call than a generation and
 * it is the shop window: the signed-in roaster should not be stingier than the
 * anonymous one on the landing page.
 *
 * Keep in step with `supabase/migrations/20260830020000_roast_daily_cap.sql`.
 */
export const FREE_TIER_DAILY_ROASTS = 3

/** Roasts a visitor without an account gets per IP per day (`/api/roast/public`). */
export const PUBLIC_DAILY_ROASTS_PER_IP = 2

/**
 * What `claim_roast()` returns when the allowance is spent, the caller is not
 * authenticated, or the tier allows no roasts.
 *
 * Named because `< 0` at three call sites is a magic comparison, and because
 * the function returns the new count on success, so any non-negative number is
 * a successful claim.
 */
export const CLAIM_REFUSED = -1

/** True when a `claim_roast()` result means the roast may not proceed. */
export function claimWasRefused(claimed: unknown): boolean {
  // A non-number means the RPC returned something unexpected. Treating that as
  // refused keeps a broken response from becoming an unlimited allowance.
  if (typeof claimed !== 'number' || Number.isNaN(claimed)) return true
  return claimed < 0
}
