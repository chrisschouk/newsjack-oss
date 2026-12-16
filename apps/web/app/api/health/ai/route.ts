/**
 * Liveness check for the content generation path.
 *
 * Content generation is the product. On 7 Aug 2026 the OpenRouter key hit its
 * monthly cap and generation was dead for three days before a human noticed.
 * This route was built in response, and on 1 Sep 2026 it failed at the same
 * job: it answered `{"status":"ok","hasFallback":true}` while both providers
 * were failing, because both fields were computed from which environment
 * variables were set rather than from any call anybody had made.
 *
 * So it no longer derives anything from configuration:
 *
 *   GET /api/health/ai            -> the last observed probe, no model call
 *   GET /api/health/ai?probe=1    -> probes every model in the chain, requires
 *                                    cron auth, and records the result
 *
 * The unauthenticated form reports `unknown` when there is no recent probe to
 * report. Saying "I cannot see" is the one answer that was missing.
 */

import { NextRequest, NextResponse } from 'next/server'
import { configuredModels, probeModels } from '@/lib/ai'
import {
  httpStatusFor,
  observedHealth,
  readLastProbe,
  recordProbe,
  summariseProbes,
} from '@/lib/ai-health'
import { requireCronAuth } from '@/lib/cron-auth'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** The cheap form: what the last real probe found. */
async function reportObserved(models: string[]) {
  const observed = observedHealth(await readLastProbe())

  return NextResponse.json(
    {
      service: 'newsjack-ai',
      timestamp: new Date().toISOString(),
      models,
      probed: false,
      ...observed,
    },
    { status: httpStatusFor(observed.status, observed.reason), headers: NO_STORE }
  )
}

/** The expensive form: one real call per model in the chain. */
async function runProbe(models: string[]) {
  const startedAt = Date.now()
  const probes = await probeModels()
  const verdict = summariseProbes(probes)

  await recordProbe(probes, verdict)

  if (verdict.status !== 'ok') {
    // The whole point of the rewrite. `degraded` answers 200 because the
    // product still serves, so this log line is the only thing that carries it
    // into the error feed, and it names the model and the reason.
    const failed = probes
      .filter((p) => !p.ok)
      .map((p) => `${p.model} (${p.reason}: ${p.detail ?? 'no detail'})`)
      .join('; ')
    console.error(
      `[health/ai] ${verdict.status}: ${verdict.healthyCount}/${verdict.totalCount} models answered. Failing: ${failed}`
    )
  }

  return NextResponse.json(
    {
      service: 'newsjack-ai',
      timestamp: new Date().toISOString(),
      models,
      probed: true,
      status: verdict.status,
      hasFallback: verdict.hasFallback,
      healthyCount: verdict.healthyCount,
      totalCount: verdict.totalCount,
      latencyMs: Date.now() - startedAt,
      // Full detail is fine here: this branch is behind cron auth.
      results: probes,
    },
    { status: httpStatusFor(verdict.status), headers: NO_STORE }
  )
}

export async function GET(request: NextRequest) {
  const models = configuredModels()

  if (models.length === 0) {
    return NextResponse.json(
      {
        service: 'newsjack-ai',
        timestamp: new Date().toISOString(),
        models,
        status: 'down',
        hasFallback: false,
        reason: 'not_configured',
      },
      { status: 503, headers: NO_STORE }
    )
  }

  if (request.nextUrl.searchParams.get('probe') === null) return reportObserved(models)

  const authError = requireCronAuth(request)
  if (authError) return authError

  return runProbe(models)
}
