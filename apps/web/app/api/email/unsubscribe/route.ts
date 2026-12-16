/**
 * One-click unsubscribe for the morning angles digest.
 *
 * GET /api/email/unsubscribe?u=<userId>&t=<hmac> — link in every digest.
 * POST supports RFC 8058 List-Unsubscribe-Post one-click from mail clients.
 * Token is an HMAC of the user id, so no pre-provisioned row is needed.
 */

import { siteUrl } from '@/lib/site'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { verifyUnsubscribeToken } from '@/lib/briefing-email'
import {
  LEAD_BRIEFING_SOURCE,
  unsubscribedMetadata,
  verifyLeadUnsubscribe,
} from '@/lib/lead-briefing'

function adminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) return null
  return createClient<Database>(supabaseUrl, serviceKey, { auth: { persistSession: false } })
}

/** A no-account briefing lead: the row's metadata records the unsubscribe. */
async function unsubscribeLead(leadId: string, token: string): Promise<NextResponse> {
  if (!verifyLeadUnsubscribe(leadId, token)) {
    return NextResponse.json({ error: 'invalid unsubscribe link' }, { status: 400 })
  }
  const supabase = adminClient()
  if (!supabase) return NextResponse.json({ error: 'service unavailable' }, { status: 503 })

  const { data: lead } = await supabase
    .from('lead_captures')
    .select('id, metadata')
    .eq('id', leadId)
    .eq('source', LEAD_BRIEFING_SOURCE)
    .maybeSingle()
  if (!lead) return NextResponse.json({ error: 'invalid unsubscribe link' }, { status: 400 })

  const metadata = unsubscribedMetadata(lead.metadata, new Date())
  const { error } = await supabase
    .from('lead_captures')
    .update({
      metadata:
        metadata as unknown as Database['public']['Tables']['lead_captures']['Update']['metadata'],
    })
    .eq('id', leadId)
  if (error) return NextResponse.json({ error: 'could not unsubscribe' }, { status: 503 })
  return confirmationPage(
    'No more morning briefing emails. Leave your email on newsjack.cc again any time to come back.'
  )
}

async function unsubscribe(req: NextRequest): Promise<NextResponse> {
  const leadId = req.nextUrl.searchParams.get('lead')
  if (leadId) return unsubscribeLead(leadId, req.nextUrl.searchParams.get('t') ?? '')

  const userId = req.nextUrl.searchParams.get('u') ?? ''
  const token = req.nextUrl.searchParams.get('t') ?? ''

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return NextResponse.json({ error: 'invalid unsubscribe link' }, { status: 400 })
  }

  const supabase = adminClient()
  if (!supabase) return NextResponse.json({ error: 'service unavailable' }, { status: 503 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle()
  if (!profile) {
    return NextResponse.json({ error: 'invalid unsubscribe link' }, { status: 400 })
  }

  await supabase.from('email_subscriptions').upsert(
    {
      user_id: userId,
      email: profile.email,
      status: 'unsubscribed',
      source: 'unsubscribe-link',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )

  return confirmationPage(
    'No more morning angle emails. You can re-enable them any time from your dashboard settings.'
  )
}

function confirmationPage(message: string): NextResponse {
  return new NextResponse(
    `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Unsubscribed</title></head>
<body style="margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#020617;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;">
  <div style="text-align:center;padding:24px;">
    <h1 style="font-size:22px;margin-bottom:8px;">You're unsubscribed</h1>
    <p style="color:#94a3b8;">${message}</p>
    <a href="${siteUrl()}" style="color:#f87171;">Back to NewsJack</a>
  </div>
</body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  )
}

export async function GET(req: NextRequest) {
  return unsubscribe(req)
}

export async function POST(req: NextRequest) {
  return unsubscribe(req)
}
