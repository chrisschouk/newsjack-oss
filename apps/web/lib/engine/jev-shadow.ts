/**
 * Jev relevance shadow: records Jev's reading next to the story the existing
 * scorer already decided to store. Never chooses what gets stored, never
 * changes `relevance_score`, and never fails the scan.
 *
 * Chris approved running this in the live 5-minute scan on 29 Sep 2026: every
 * story still gets its stored relevance from `scoreStory` exactly as before,
 * and Jev's score is recorded alongside for comparison
 * (`docs/system/AGENT_NARRATIVE.md`, jev-relevance.ts header).
 *
 * Two things bound this so it cannot turn a news-heavy tick into a timeout:
 *
 *   1. It only runs for a group that already cleared MIN_RELEVANCE_TO_STORE,
 *      i.e. only for stories the scan is storing anyway. That is already a
 *      small fraction of everything fetched.
 *   2. `ShadowBudget` caps how many of those get a Jev call in one scan tick
 *      (default 30, `NEWSJACK_JEV_SHADOW_MAX_PER_SCAN`). The scan has a 300s
 *      ceiling (`apps/web/app/api/engine/scan/route.ts`); at the default 4s
 *      shadow timeout, a fully exhausted budget adds at most two minutes,
 *      and a typical tick stores far fewer than 30 groups.
 *
 * Off unless `NEWSJACK_JEV_SHADOW_ENABLED` is exactly `'true'`.
 */

import { jevRelevance, type JevRelevanceResult } from '@/lib/engine/jev-relevance'

const DEFAULT_TIMEOUT_MS = 4_000
const DEFAULT_MAX_PER_SCAN = 30

export function isJevShadowEnabled(): boolean {
  return process.env.NEWSJACK_JEV_SHADOW_ENABLED === 'true'
}

function positiveIntEnv(name: string, fallback: number): number {
  const raw = Number(process.env[name])
  return Number.isFinite(raw) && raw > 0 ? raw : fallback
}

function shadowTimeoutMs(): number {
  return positiveIntEnv('NEWSJACK_JEV_SHADOW_TIMEOUT_MS', DEFAULT_TIMEOUT_MS)
}

function shadowMaxPerScan(): number {
  return positiveIntEnv('NEWSJACK_JEV_SHADOW_MAX_PER_SCAN', DEFAULT_MAX_PER_SCAN)
}

/**
 * One counter per scan tick, created once in `runScan` and threaded down to
 * every group that qualifies for a shadow score. Caps total Jev calls per
 * tick regardless of how many industries or sources are being scanned.
 */
export interface ShadowBudget {
  tryConsume(): boolean
}

export function createShadowBudget(limit = shadowMaxPerScan()): ShadowBudget {
  let remaining = limit
  return {
    tryConsume(): boolean {
      if (remaining <= 0) return false
      remaining -= 1
      return true
    },
  }
}

/** The five nullable `stories` columns this can attach to an insert row. */
export interface JevShadowRow {
  jev_relevance: number
  jev_ambiguous: boolean
  jev_model: string
  jev_scored_at: string
  jev_cost_usd: number | null
}

function toRow(result: JevRelevanceResult): JevShadowRow {
  return {
    jev_relevance: result.score,
    jev_ambiguous: result.ambiguous,
    jev_model: result.model,
    jev_scored_at: new Date().toISOString(),
    jev_cost_usd: result.costUsd,
  }
}

function timeoutAfter(ms: number): Promise<null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), ms)
  })
}

export interface JevShadowDeps {
  /** Test seam. Production uses `jevRelevance` from `lib/engine/jev-relevance`. */
  jevRelevance?: typeof jevRelevance
  fetch?: typeof fetch
}

/**
 * Score one story with Jev for comparison only.
 *
 * Never throws: disabled, an exhausted budget, a slow response past the
 * timeout, or any error from Jev itself all resolve to `null` rather than
 * rejecting. The caller stores whatever comes back alongside the relevance
 * `scoreStory` already decided, never instead of it.
 */
export async function jevShadowScore(
  title: string,
  summary: string,
  industry: string,
  focus: string | null | undefined,
  budget: ShadowBudget,
  deps: JevShadowDeps = {}
): Promise<JevShadowRow | null> {
  if (!isJevShadowEnabled()) return null
  if (!budget.tryConsume()) return null

  const call = deps.jevRelevance ?? jevRelevance
  try {
    const result = await Promise.race([
      call(title, summary, industry, focus, { fetch: deps.fetch }),
      timeoutAfter(shadowTimeoutMs()),
    ])
    return result ? toRow(result) : null
  } catch (error) {
    // Never echo the thrown value onward: same reasoning as jev-relevance.ts
    // — a shadow reading we could not take is silently absent, not a reason
    // to touch the stored relevance or fail the scan.
    console.warn('Jev shadow score failed, leaving jev_* columns null:', error)
    return null
  }
}
