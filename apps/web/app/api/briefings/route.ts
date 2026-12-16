/**
 * GET /api/briefings — the public daily briefings as JSON.
 *
 * The same rows `/briefings` and `/briefings/[date]` render, minus the
 * copy-ready lead draft, which the public page does not print either. It
 * exists for the in-page WebMCP tools (`get_brief`, `search_angles`), which
 * fetch it only when an agent calls them, so a page load costs nothing extra.
 *
 *   ?date=YYYY-MM-DD  one briefing, 404 if there is none for that day
 *   ?limit=N          the most recent N (default 7, at most 30)
 *   ?index=1          with limit: dates, headlines and URLs only, no stories
 *
 * Read-only and unauthenticated, like the pages it mirrors.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getBriefingByDate, listAllBriefings } from '@/lib/briefings-server'
import { toBriefingIndexEntry, toPublicBriefing } from '@/lib/briefings-public'

const DEFAULT_LIMIT = 7
const MAX_LIMIT = 30
const CACHE = 'public, s-maxage=3600, stale-while-revalidate=86400'
const DATE = /^\d{4}-\d{2}-\d{2}$/

function boundedLimit(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '', 10)
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_LIMIT
  return Math.min(parsed, MAX_LIMIT)
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const date = params.get('date')

  if (date !== null) {
    if (!DATE.test(date)) {
      return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 })
    }
    const briefing = await getBriefingByDate(date)
    if (!briefing) {
      return NextResponse.json({ error: `No briefing for ${date}` }, { status: 404 })
    }
    return NextResponse.json(
      { briefing: toPublicBriefing(briefing) },
      { headers: { 'Cache-Control': CACHE } }
    )
  }

  const recent = (await listAllBriefings()).slice(0, boundedLimit(params.get('limit')))
  const headers = { 'Cache-Control': CACHE }
  if (params.get('index') === '1') {
    return NextResponse.json({ briefings: recent.map(toBriefingIndexEntry) }, { headers })
  }
  return NextResponse.json({ briefings: recent.map(toPublicBriefing) }, { headers })
}
