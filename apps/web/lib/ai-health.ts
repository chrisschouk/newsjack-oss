/**
 * Turning probe results into a health verdict, and remembering them.
 *
 * Split out of the route so the verdict is testable without a network or a
 * database. The rule the whole file exists to enforce: a health endpoint
 * reports what it *observed*, never what it was *configured* with.
 */

import { createClient } from '@supabase/supabase-js'
import type { FailureReason, ModelProbe } from '@/lib/ai'
import type { Database } from '@/lib/database.types'
import { toJson } from '@/lib/database'

export type HealthStatus = 'ok' | 'degraded' | 'down' | 'unknown'

/** Three missed runs of the 30-minute cron. Past this we admit we cannot see. */
export const STALE_AFTER_MINUTES = 90

export interface HealthVerdict {
  status: Exclude<HealthStatus, 'unknown'>
  healthyCount: number
  totalCount: number
  /**
   * A rung other than the primary answered a real call.
   *
   * This used to be `providers.length > 1`, which counted keys present in the
   * environment. On 1 Sep 2026 it reported true while the second provider had
   * been answering "your credit balance is too low" for weeks.
   */
  hasFallback: boolean
}

export function summariseProbes(probes: ModelProbe[]): HealthVerdict {
  const healthyCount = probes.filter((p) => p.ok).length
  const totalCount = probes.length

  return {
    status: verdictStatus(healthyCount, totalCount),
    healthyCount,
    totalCount,
    hasFallback: probes.slice(1).some((p) => p.ok),
  }
}

function verdictStatus(healthy: number, total: number): Exclude<HealthStatus, 'unknown'> {
  if (total === 0 || healthy === 0) return 'down'
  return healthy === total ? 'ok' : 'degraded'
}

export interface StoredProbe {
  probedAt: string
  status: Exclude<HealthStatus, 'unknown'>
  healthyCount: number
  totalCount: number
  models: ModelProbe[]
}

const FAILURE_REASONS = new Set<FailureReason>([
  'not_configured',
  'credit',
  'auth',
  'model_missing',
  'rate_limit',
  'timeout',
  'unavailable',
  'empty',
])

function readStoredModel(candidate: unknown): ModelProbe | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null
  const value = candidate as Record<string, unknown>
  if (
    typeof value.model !== 'string' ||
    typeof value.ok !== 'boolean' ||
    typeof value.latencyMs !== 'number'
  ) {
    return null
  }

  const probe: ModelProbe = {
    model: value.model,
    ok: value.ok,
    latencyMs: value.latencyMs,
  }
  if (typeof value.reason === 'string' && FAILURE_REASONS.has(value.reason as FailureReason)) {
    probe.reason = value.reason as FailureReason
  }
  if (typeof value.detail === 'string') probe.detail = value.detail
  return probe
}

function readStoredModels(
  value: Database['public']['Tables']['ai_health_probes']['Row']['models']
): ModelProbe[] {
  if (!Array.isArray(value)) return []
  return value.map(readStoredModel).filter((probe): probe is ModelProbe => probe !== null)
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

/**
 * Persists one probe. Best-effort on purpose: a health check that 500s because
 * it could not write its own history is worse than one that reports the truth
 * it just measured and moves on.
 */
export async function recordProbe(probes: ModelProbe[], verdict: HealthVerdict): Promise<void> {
  const supabase = serviceClient()
  if (!supabase) return

  const { error } = await supabase.from('ai_health_probes').insert({
    status: verdict.status,
    healthy_count: verdict.healthyCount,
    total_count: verdict.totalCount,
    models: toJson(probes),
  })

  if (error) console.error('[health/ai] could not record the probe result:', error.message)
}

export async function readLastProbe(): Promise<StoredProbe | null> {
  const supabase = serviceClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('ai_health_probes')
    .select('probed_at, status, healthy_count, total_count, models')
    .order('probed_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data) return null

  if (!['ok', 'degraded', 'down'].includes(data.status)) return null

  return {
    probedAt: data.probed_at,
    status: data.status as StoredProbe['status'],
    healthyCount: data.healthy_count,
    totalCount: data.total_count,
    models: readStoredModels(data.models),
  }
}

export interface ObservedHealth {
  status: HealthStatus
  hasFallback: boolean
  /** Set when we cannot see: no probe on record, or the last one is too old. */
  reason?: 'no_probe_yet' | 'probe_stale'
  lastProbe?: {
    at: string
    ageMinutes: number
    status: Exclude<HealthStatus, 'unknown'>
    models: Array<{ model: string; ok: boolean; reason?: string }>
  }
}

/**
 * What the cheap, unauthenticated GET should say.
 *
 * A probe older than STALE_AFTER_MINUTES is not evidence of health, so it is
 * reported as `unknown` rather than repeated as fact. Having never probed at
 * all is also `unknown`, which is the honest answer in the half hour after a
 * fresh deploy.
 */
export function observedHealth(last: StoredProbe | null, now: Date = new Date()): ObservedHealth {
  if (!last) return { status: 'unknown', hasFallback: false, reason: 'no_probe_yet' }

  const ageMinutes = Math.round((now.getTime() - new Date(last.probedAt).getTime()) / 60_000)
  const stale = ageMinutes > STALE_AFTER_MINUTES

  return {
    status: stale ? 'unknown' : last.status,
    hasFallback: !stale && last.models.slice(1).some((m) => m.ok),
    ...(stale ? { reason: 'probe_stale' as const } : {}),
    lastProbe: {
      at: last.probedAt,
      ageMinutes,
      status: last.status,
      // Deliberately no `detail`: the raw provider message can carry account
      // and key identifiers, and this half of the endpoint is public.
      models: last.models.map((m) => ({
        model: m.model,
        ok: m.ok,
        ...(m.reason ? { reason: m.reason } : {}),
      })),
    },
  }
}

/**
 * HTTP status for a verdict.
 *
 * 503 means "generation cannot serve a request", and nothing else. `degraded`
 * is deliberately a 200: the product is working, the safety net is not, and
 * flapping a monitor for that trains people to ignore it. Degradation is
 * surfaced by the log line and by the `status` field instead.
 */
export function httpStatusFor(status: HealthStatus, reason?: string): number {
  if (status === 'down') return 503
  if (status === 'unknown' && reason === 'probe_stale') return 503
  return 200
}
