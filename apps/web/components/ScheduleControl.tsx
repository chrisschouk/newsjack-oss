'use client'

/**
 * Set, move or drop a post's send time.
 *
 * The schedule queue has been built and running for weeks: an owner-scoped API,
 * a cron every fifteen minutes, and a `ready` status meaning due and waiting.
 * Nothing a person can click has ever written to it. `scheduled_for` is null on
 * every row in production because the only callers were the MCP tool
 * definitions, so the whole path existed for agents and not for the person
 * whose account it is.
 *
 * The wording matters more than the widget. A cron has nobody to ask for
 * approval, so `/api/cron/scheduler` moves a due post to `ready` and stops
 * there on purpose. Calling this "schedule" without saying so would promise a
 * send that never happens, which is the same defect PR #101 fixed in the MCP.
 */

import { useState } from 'react'
import { CalendarClock, Loader2 } from 'lucide-react'
import { canSchedule, hasPendingSend, type PostStatus } from '@/lib/domain/post-lifecycle'
import { fromLondonInputValue, toLondonInputValue } from './due-label'

export interface ScheduleOutcome {
  status: PostStatus
  scheduledFor: string | null
}

/** The soonest a send time may be set, as the input's `min`. */
function nowLondon(): string {
  return toLondonInputValue(new Date().toISOString())
}

async function postSchedule(body: Record<string, unknown>): Promise<void> {
  const res = await fetch('/api/settings/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    throw new Error(detail?.error ?? 'Could not save that send time.')
  }
}

export function ScheduleControl({
  contentId,
  status,
  scheduledFor,
  onScheduled,
  className = '',
}: {
  contentId: string
  status: unknown
  scheduledFor: string | null
  onScheduled?: (outcome: ScheduleOutcome) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(() => toLondonInputValue(scheduledFor))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A post mid-publish or already posted has no send time to set. Rendering a
  // disabled control would only invite the click.
  if (!canSchedule(status)) return null

  const pending = hasPendingSend(status)

  async function run(body: Record<string, unknown>, outcome: ScheduleOutcome) {
    setSaving(true)
    setError(null)
    try {
      await postSchedule(body)
      onScheduled?.(outcome)
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that send time.')
    } finally {
      setSaving(false)
    }
  }

  function handleSave() {
    const iso = fromLondonInputValue(value)
    if (!iso) {
      setError('Pick a date and time first.')
      return
    }
    if (new Date(iso).getTime() <= Date.now()) {
      setError('Pick a time in the future.')
      return
    }
    void run(
      { action: 'schedule', content_id: contentId, scheduled_for: iso },
      { status: 'scheduled', scheduledFor: iso }
    )
  }

  function handleCancel() {
    setValue('')
    void run({ action: 'cancel', content_id: contentId }, { status: 'draft', scheduledFor: null })
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 text-sm text-brand-400 hover:text-brand-300 ${className}`}
      >
        <CalendarClock className="w-4 h-4" />
        {pending ? 'Change send time' : 'Schedule a reminder'}
      </button>
    )
  }

  return (
    <div className={`rounded-lg border border-white/10 bg-slate-950/40 p-3 space-y-2 ${className}`}>
      <label htmlFor={`schedule-${contentId}`} className="block text-sm text-slate-300">
        Remind me to post this at (UK time)
      </label>
      <input
        id={`schedule-${contentId}`}
        type="datetime-local"
        value={value}
        min={nowLondon()}
        onChange={(e) => setValue(e.target.value)}
        className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <p className="text-xs text-slate-400">
        Nothing posts on its own. At that time the post moves to Waiting for you, and you press
        Publish.
      </p>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-brand-500/20 text-brand-300 border border-brand-500/30 hover:bg-brand-500/30 disabled:opacity-50"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save time
        </button>
        {pending && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={saving}
            className="px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
          >
            Remove send time
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={saving}
          className="px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
        >
          Close
        </button>
      </div>
    </div>
  )
}
