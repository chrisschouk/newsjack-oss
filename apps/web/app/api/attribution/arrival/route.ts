/**
 * Counts arrivals from AI answer engines (lib/answer-engine.ts).
 *
 * PostHog in the browser only starts after cookie consent, and most visitors
 * never answer the banner, so a client-only event would undercount the one
 * channel this is meant to measure. This records the same event server-side
 * with no cookie, no person profile and no personal data: a random id per
 * arrival, the engine, the signal and the landing path. The browser fires it
 * once per arrival with `navigator.sendBeacon`.
 */

import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { parseArrivalReport } from '@/lib/answer-engine'
import { flushServer, trackServer } from '@/lib/analytics-server'

export async function POST(req: NextRequest) {
  const report = parseArrivalReport(await req.json().catch(() => null))
  if (!report) return NextResponse.json({ error: 'Invalid arrival' }, { status: 400 })

  await trackServer(`answer-engine-${randomUUID()}`, 'answer_engine_arrival', {
    engine: report.engine,
    via: report.via,
    landing_path: report.landingPath,
    recorded: 'server',
    $process_person_profile: false,
  })
  await flushServer()
  return new NextResponse(null, { status: 204 })
}
