import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { SOURCES } from '@/lib/engine/sources'
import { isIndustrySlug } from '@/lib/domain/industries'
import { normaliseFeedUrl, UnsafeFeedUrlError } from '@/lib/engine/feed-url'

type ServerSupabase = Awaited<ReturnType<typeof createClient>>
type RequestBody = Record<string, unknown>

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

function requiredString(body: RequestBody, key: string): string | null {
  const value = body[key]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

async function addSource(supabase: ServerSupabase, userId: string, body: RequestBody) {
  const name = requiredString(body, 'name')
  const url = requiredString(body, 'url')
  const industrySlug = requiredString(body, 'industry_slug')
  if (!name || !url || !industrySlug) return badRequest('Missing name, url, or industry_slug')
  if (!isIndustrySlug(industrySlug)) return badRequest('Unknown industry_slug')

  let feedUrl: string
  try {
    feedUrl = normaliseFeedUrl(url)
  } catch (error) {
    if (error instanceof UnsafeFeedUrlError) return badRequest(error.message)
    throw error
  }

  const { data, error } = await supabase
    .from('user_sources')
    .insert({ user_id: userId, name, url: feedUrl, industry_slug: industrySlug, is_custom: true })
    .select()
    .single()
  if (error) throw error
  return NextResponse.json({ source: data, success: true })
}

async function removeSource(supabase: ServerSupabase, userId: string, body: RequestBody) {
  const sourceId = requiredString(body, 'source_id')
  if (!sourceId) return badRequest('Missing source_id')

  const { error } = await supabase
    .from('user_sources')
    .delete()
    .eq('id', sourceId)
    .eq('user_id', userId)
  if (error) throw error
  return NextResponse.json({ success: true })
}

async function toggleSource(supabase: ServerSupabase, userId: string, body: RequestBody) {
  const sourceId = requiredString(body, 'source_id')
  if (!sourceId) return badRequest('Missing source_id')
  if (typeof body.active !== 'boolean') return badRequest('Missing active state')

  const { data, error } = await supabase
    .from('user_sources')
    .update({ is_active: body.active })
    .eq('id', sourceId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return NextResponse.json({ source: data, success: true })
}

async function disableGlobalSource(supabase: ServerSupabase, userId: string, body: RequestBody) {
  const sourceName = requiredString(body, 'source_name')
  const industrySlug = requiredString(body, 'industry_slug')
  if (!sourceName) return badRequest('Missing source_name')
  if (!industrySlug || !isIndustrySlug(industrySlug)) return badRequest('Unknown industry_slug')

  const { error } = await supabase
    .from('disabled_global_sources')
    .upsert(
      { user_id: userId, source_name: sourceName, industry_slug: industrySlug },
      { onConflict: 'user_id,source_name' }
    )
  if (error) throw error
  return NextResponse.json({ success: true })
}

async function enableGlobalSource(supabase: ServerSupabase, userId: string, body: RequestBody) {
  const sourceName = requiredString(body, 'source_name')
  if (!sourceName) return badRequest('Missing source_name')

  const { error } = await supabase
    .from('disabled_global_sources')
    .delete()
    .eq('user_id', userId)
    .eq('source_name', sourceName)
  if (error) throw error
  return NextResponse.json({ success: true })
}

function handleSourceAction(supabase: ServerSupabase, userId: string, body: RequestBody) {
  switch (body.action) {
    case 'add':
      return addSource(supabase, userId, body)
    case 'remove':
      return removeSource(supabase, userId, body)
    case 'toggle':
      return toggleSource(supabase, userId, body)
    case 'disable_global':
      return disableGlobalSource(supabase, userId, body)
    case 'enable_global':
      return enableGlobalSource(supabase, userId, body)
    default:
      return badRequest(`Unknown action: ${String(body.action)}`)
  }
}

/**
 * GET /api/settings/sources — return the user's sources summary.
 * Used by the WebMCPProvider's list_sources tool.
 * Returns custom_sources, disabled_global_sources, and available_industries
 * so the client can show what global sources exist to toggle.
 */
export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const [customRes, disabledRes, industriesRes] = await Promise.all([
      supabase
        .from('user_sources')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      supabase.from('disabled_global_sources').select('source_name').eq('user_id', user.id),
      supabase
        .from('user_industries')
        .select('industry_slug')
        .eq('user_id', user.id)
        .eq('is_active', true),
    ])

    const userIndustries = (industriesRes.data || []).map((r) => r.industry_slug)

    // Build per-industry global source listings, marking disabled ones
    const disabled = new Set((disabledRes.data || []).map((r) => r.source_name))
    const globalSources: Record<string, { name: string; url: string; disabled: boolean }[]> = {}
    for (const [slug, sources] of Object.entries(SOURCES)) {
      if (userIndustries.includes(slug)) {
        globalSources[slug] = sources.map((s) => ({
          name: s.name,
          url: s.url,
          disabled: disabled.has(s.name),
        }))
      }
    }

    return NextResponse.json({
      custom_sources: customRes.data || [],
      disabled_global_sources: Array.from(disabled),
      global_sources: globalSources,
    })
  } catch (err) {
    console.error('Sources GET error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}

/**
 * POST /api/settings/sources — manage sources.
 * Actions: add, remove, toggle, disable_global, enable_global.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const body = (await request.json()) as unknown
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return badRequest('Request body must be an object')
    }
    return handleSourceAction(supabase, user.id, body as RequestBody)
  } catch (err) {
    console.error('Sources POST error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
