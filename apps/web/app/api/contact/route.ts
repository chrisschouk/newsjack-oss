/** Persist a public contact enquiry and attempt its team notification. */

import { contactEmail as teamInbox, emailFrom } from '@/lib/site'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { Resend } from 'resend'
import { z } from 'zod'

const FROM = emailFrom()
const TEAM_INBOX = teamInbox()

const TYPE_LABELS: Record<string, string> = {
  general: 'General Enquiry',
  agency: 'Agency / Enterprise',
  support: 'Technical Support',
  partnership: 'Partnership',
}

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Invalid email').max(254),
  company: z.string().trim().max(100).optional(),
  message: z.string().trim().min(1, 'Message is required').max(5000),
  type: z.enum(['general', 'agency', 'support', 'partnership']),
})

type Contact = z.infer<typeof contactSchema>

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

async function persistContact(contact: Contact): Promise<void> {
  const supabase = serviceClient()
  if (!supabase) throw new Error('Contact storage is not configured.')
  const { error } = await supabase.from('contact_messages').insert({
    ...contact,
    company: contact.company ?? null,
  })
  if (error) throw error
}

function contactEmail(contact: Contact) {
  const typeLabel = TYPE_LABELS[contact.type] ?? contact.type
  return {
    from: FROM,
    to: TEAM_INBOX,
    replyTo: contact.email,
    subject: `[Contact: ${typeLabel}] ${contact.name}`,
    text: `New contact enquiry via newsjack.cc\n\nType: ${typeLabel}\nName: ${contact.name}\nEmail: ${contact.email}\nCompany: ${contact.company || '(not provided)'}\n\nMessage:\n${contact.message}`,
  }
}

async function notifyTeam(contact: Contact): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const result = await new Resend(key).emails.send(contactEmail(contact))
    if (!result.error && result.data?.id) return true
    console.error('[contact] Resend refused send', result.error)
  } catch (error) {
    console.error('[contact] Resend send failed', error)
  }
  return false
}

function requestError(error: unknown) {
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 }
    )
  }
  console.error('[contact] enquiry was not persisted', error)
  return NextResponse.json({ error: 'Could not accept the enquiry. Try again.' }, { status: 503 })
}

export async function POST(req: NextRequest) {
  try {
    const contact = contactSchema.parse(await req.json())
    await persistContact(contact)
    const delivered = await notifyTeam(contact)
    return NextResponse.json({ ok: true, stored: true, delivered })
  } catch (error) {
    return requestError(error)
  }
}
