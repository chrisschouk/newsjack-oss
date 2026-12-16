#!/usr/bin/env node
/**
 * How much does Jev's shadow score agree with the stored relevance, on real
 * production stories?
 *
 * Why this exists. `pnpm eval:relevance` compares the two scorers on 12
 * authored fixtures with authored expected bands — useful for a first read,
 * but a fixture set of 12 cannot say what happens across the actual mix of
 * sources and industries the scan sees every five minutes. Once the shadow
 * is live (`NEWSJACK_JEV_SHADOW_ENABLED=true`, `lib/engine/jev-shadow.ts`),
 * every stored story carries both readings, so this reads them back instead
 * of calling either model again. Read-only and free to run repeatedly.
 *
 * Reports, for Chris to read after a week or two and decide whether Jev is
 * worth promoting out of shadow:
 *
 *   - band agreement: same low/mid/high band as `relevance-dual-run.eval.ts`
 *     (0-0.4 / 0.4-0.7 / 0.7-1), so this is directly comparable to that
 *     report's numbers.
 *   - mean absolute difference between the two scores.
 *   - ambiguity rate: how often Jev flagged a story as needing a human.
 *   - cost: summed from `jev_cost_usd`, stored per row at scoring time
 *     rather than recomputed here, so this never calls TypeSafe.
 *
 * No threshold and no failure mode tied to the numbers themselves: this is a
 * measurement, not a gate, exactly like the dual-run eval it complements.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

/** Matches BAND_RANGES in apps/web/eval/relevance-dual-run.eval.ts. */
const BAND_RANGES = { low: [0, 0.4], mid: [0.4, 0.7], high: [0.7, 1] }
const SAMPLE_LIMIT = 500

export const meta = {
  id: 'jev-shadow-agreement',
  question: "How much does Jev's shadow score agree with the stored relevance, in production?",
  reads: 'production database (stories, jev_* columns)',
  cost: 'cheap',
}

export function storedShadowRowsPath(limit = SAMPLE_LIMIT) {
  const params = new URLSearchParams({
    select: 'relevance_score,jev_relevance,jev_ambiguous,jev_cost_usd,jev_scored_at',
    jev_scored_at: 'not.is.null',
    order: 'jev_scored_at.desc',
    limit: String(limit),
  })
  return `stories?${params}`
}

function bandOf(score) {
  if (score < BAND_RANGES.low[1]) return 'low'
  if (score < BAND_RANGES.mid[1]) return 'mid'
  return 'high'
}

/**
 * Turn the raw rows into the report. Pure so it is unit-testable without a
 * live database.
 */
export function summarise(rows) {
  const usable = rows.filter(
    (row) => typeof row.relevance_score === 'number' && typeof row.jev_relevance === 'number'
  )
  if (usable.length === 0) {
    return {
      ok: null,
      summary: 'no stored story has a Jev shadow score yet',
      detail: [
        'Either NEWSJACK_JEV_SHADOW_ENABLED is not set to "true" in this environment,',
        'or the flag has been on for less than one scan tick.',
      ],
    }
  }

  const agreements = usable.filter(
    (row) => bandOf(row.relevance_score) === bandOf(row.jev_relevance)
  ).length
  const absDiffs = usable.map((row) => Math.abs(row.relevance_score - row.jev_relevance))
  const meanAbsDiff = absDiffs.reduce((sum, value) => sum + value, 0) / usable.length
  const ambiguousCount = usable.filter((row) => row.jev_ambiguous === true).length
  const costs = usable.map((row) => row.jev_cost_usd).filter((value) => typeof value === 'number')
  const totalCost = costs.reduce((sum, value) => sum + value, 0)

  return {
    ok: true,
    summary:
      `${usable.length} shadow-scored stories: ` +
      `${agreements}/${usable.length} band agreement (${((agreements / usable.length) * 100).toFixed(0)}%), ` +
      `mean |diff| ${meanAbsDiff.toFixed(3)}, ` +
      `${ambiguousCount}/${usable.length} flagged ambiguous by Jev`,
    detail: [
      `Band agreement: ${agreements}/${usable.length}`,
      `Mean absolute difference: ${meanAbsDiff.toFixed(4)}`,
      `Ambiguity rate: ${((ambiguousCount / usable.length) * 100).toFixed(1)}%`,
      `Cost: $${totalCost.toFixed(6)} total over ${costs.length} rows with a reported cost` +
        (costs.length < usable.length ? ` (${usable.length - costs.length} rows unreported)` : ''),
      `Sample: most recent ${usable.length} of up to ${SAMPLE_LIMIT} requested, newest first.`,
    ],
  }
}

export async function run({ fetchImpl = fetch, limit = SAMPLE_LIMIT } = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return {
      ok: null,
      summary: 'could not check: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY not set',
      detail: ['Locally:  set -a; source .env; set +a', 'In CI:    GitHub Actions secrets'],
    }
  }

  const res = await fetchImpl(`${SUPABASE_URL}/rest/v1/${storedShadowRowsPath(limit)}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Supabase returned ${res.status} for stories`)

  const rows = await res.json()
  return summarise(rows)
}
