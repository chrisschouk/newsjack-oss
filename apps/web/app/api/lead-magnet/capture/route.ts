/** Persist a known lead-magnet request and send its confirmation once. */

import { emailFrom } from '@/lib/site'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { Resend } from 'resend'
import { z } from 'zod'
import { trackServer, flushServer } from '@/lib/analytics-server'
import { INDUSTRY_SLUGS } from '@/lib/domain/industries'
import { BRIEFING_SEND_UTC } from '@/lib/public-facts'
import {
  LEAD_BRIEFING_SOURCE,
  LEAD_SURFACES,
  leadWelcomeText,
  subscribedMetadata,
} from '@/lib/lead-briefing'

const FROM = emailFrom()

const SOURCE_TO_SUBJECT = {
  'newsjack-playbook-2026-05': 'Your NewsJack Playbook is ready',
  'newsjack-quarterly-waitlist': "You're on the NewsJack quarterly list",
  'spotcheck-pitch-pack-2026-05': 'Your SpotCheck Pitch Pack is ready',
  'spotcheck-quarterly-waitlist': "You're on the SpotCheck quarterly list",
  'totalaud-pre-flight': 'Your Pre-Flight progress is saved',
  [LEAD_BRIEFING_SOURCE]: "You're on the NewsJack morning briefing",
} as const

const SOURCE_TO_DOWNLOAD: Partial<Record<keyof typeof SOURCE_TO_SUBJECT, string>> = {
  'newsjack-playbook-2026-05': 'https://newsjack.cc/downloads/newsjack-playbook-2026-05.pdf',
  'spotcheck-pitch-pack-2026-05': 'https://spotcheck.cc/downloads/spotcheck-pitch-pack-2026-05.pdf',
}

const captureSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  source: z.enum(
    Object.keys(SOURCE_TO_SUBJECT) as [
      keyof typeof SOURCE_TO_SUBJECT,
      ...(keyof typeof SOURCE_TO_SUBJECT)[],
    ]
  ),
  industry: z.enum(INDUSTRY_SLUGS).optional(),
  surface: z.enum(LEAD_SURFACES).optional(),
  answer_engine: z.string().max(40).nullish(),
})

type Capture = z.infer<typeof captureSchema>
type ServiceClient = SupabaseClient<Database>

function serviceClient(): ServiceClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

type Persisted = { inserted: boolean; id: string | null }
type MetadataJson = Database['public']['Tables']['lead_captures']['Insert']['metadata']

function captureMetadata(capture: Capture, existing: unknown): MetadataJson {
  if (capture.source !== LEAD_BRIEFING_SOURCE) return {}
  return subscribedMetadata(existing, {
    industry: capture.industry ?? 'music',
    surface: capture.surface,
    answerEngine: capture.answer_engine,
  }) as unknown as MetadataJson
}

/**
 * Inserts the capture. A repeat of the same email and source is not an error:
 * for the briefing it re-subscribes someone who had left, and nothing else.
 */
async function persistCapture(supabase: ServiceClient, capture: Capture): Promise<Persisted> {
  const { data, error } = await supabase
    .from('lead_captures')
    .insert({
      email: capture.email,
      source: capture.source,
      metadata: captureMetadata(capture, null),
    })
    .select('id')
    .single()
  if (!error) return { inserted: true, id: data?.id ?? null }
  if (error.code !== '23505') throw error
  if (capture.source === LEAD_BRIEFING_SOURCE) await resubscribe(supabase, capture)
  return { inserted: false, id: null }
}

async function resubscribe(supabase: ServiceClient, capture: Capture): Promise<void> {
  const { data } = await supabase
    .from('lead_captures')
    .select('id, metadata')
    .eq('email', capture.email)
    .eq('source', capture.source)
    .maybeSingle()
  if (!data) return
  await supabase
    .from('lead_captures')
    .update({ metadata: captureMetadata(capture, data.metadata) })
    .eq('id', data.id)
}

function confirmationText(capture: Capture, leadId: string | null): string {
  if (capture.source === LEAD_BRIEFING_SOURCE && leadId) {
    return leadWelcomeText(leadId, BRIEFING_SEND_UTC)
  }
  const downloadUrl = SOURCE_TO_DOWNLOAD[capture.source]
  if (downloadUrl) {
    return `Hi,\n\nThanks for grabbing the lead magnet. Your direct download link:\n${downloadUrl}\n\nIf you ever want to come off this list, reply with "remove" and we'll handle it the same day.\n\nChris\nTotal Audio Promo`
  }
  return `Hi,\n\nYou're on the list for ${capture.source}. We'll email when the next edition lands.\n\nChris\nTotal Audio Promo`
}

async function sendConfirmation(capture: Capture, leadId: string | null): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const result = await new Resend(key).emails.send({
      from: FROM,
      to: capture.email,
      subject: SOURCE_TO_SUBJECT[capture.source],
      text: confirmationText(capture, leadId),
    })
    if (!result.error && result.data?.id) return true
    console.error('[lead-capture] Resend refused send', result.error)
  } catch (error) {
    console.error('[lead-capture] Resend send failed', error)
  }
  return false
}

function captureError(error: unknown) {
  if (error instanceof SyntaxError || error instanceof z.ZodError) {
    return NextResponse.json({ error: 'Invalid capture request' }, { status: 400 })
  }
  console.error('[lead-capture] capture failed', error)
  return NextResponse.json({ error: 'Could not save your request. Try again.' }, { status: 503 })
}

export async function POST(req: NextRequest) {
  try {
    const capture = captureSchema.parse(await req.json())
    const supabase = serviceClient()
    if (!supabase) throw new Error('Lead capture storage is not configured.')

    const { inserted, id } = await persistCapture(supabase, capture)
    await trackServer(capture.email, 'lead_magnet_requested', {
      source: capture.source,
      surface: capture.surface ?? null,
      answer_engine: capture.answer_engine ?? null,
    })
    const delivered = inserted ? await sendConfirmation(capture, id) : false
    if (delivered) {
      await trackServer(capture.email, 'lead_magnet_delivered', { source: capture.source })
    }
    await flushServer()
    return NextResponse.json({ ok: true, stored: true, duplicate: !inserted, delivered })
  } catch (error) {
    await flushServer()
    return captureError(error)
  }
}
