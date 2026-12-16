'use client'

import { useState } from 'react'
import { track } from '@/lib/analytics'
import { BRIEFING_SEND_UTC } from '@/lib/public-facts'
import { LEAD_BRIEFING_SOURCE, type LeadSurface } from '@/lib/lead-briefing-shared'
import type { AnswerEngineId } from '@/lib/answer-engine'

type State = 'idle' | 'saving' | 'done' | 'error'

/**
 * The free morning briefing by email, with no account: one field. Stored in
 * lead_captures (lib/lead-briefing.ts) and mailed by the morning send cron.
 */
export function BriefingEmailForm({
  surface,
  answerEngine = null,
  compact = false,
}: {
  surface: LeadSurface
  answerEngine?: AnswerEngineId | null
  compact?: boolean
}) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>('idle')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!email.trim()) return
    setState('saving')
    const res = await fetch('/api/lead-magnet/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        source: LEAD_BRIEFING_SOURCE,
        industry: 'music',
        surface,
        answer_engine: answerEngine,
      }),
    }).catch(() => null)
    if (!res?.ok) return setState('error')
    setState('done')
    track('lead_magnet_requested', {
      source: LEAD_BRIEFING_SOURCE,
      surface,
      answer_engine: answerEngine,
    })
  }

  if (state === 'done') {
    return (
      <p role="status" className="text-sm text-emerald-400">
        You&apos;re on it. Tomorrow&apos;s lead story arrives at {BRIEFING_SEND_UTC} UTC, and every
        email has a one-click unsubscribe.
      </p>
    )
  }

  const inputId = `briefing-email-${surface}`
  return (
    <form onSubmit={submit} className="w-full">
      {!compact && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-white mb-1">
          Get tomorrow&apos;s music briefing by email
        </label>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id={inputId}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          aria-label={compact ? "Email for tomorrow's music briefing" : undefined}
          className="min-w-0 flex-1 bg-slate-950/90 border border-white/10 rounded-full px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-red-500"
        />
        <button
          type="submit"
          disabled={state === 'saving'}
          className="shrink-0 bg-red-500 hover:bg-red-600 text-white font-bold px-5 py-2.5 rounded-full text-sm transition-colors disabled:opacity-60"
        >
          {state === 'saving' ? 'Adding you…' : 'Send it to me'}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Free, no account. The lead story at {BRIEFING_SEND_UTC} UTC each morning. Unsubscribe in one
        click.
      </p>
      {state === 'error' && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          That did not save. Check the address and try again.
        </p>
      )}
    </form>
  )
}
