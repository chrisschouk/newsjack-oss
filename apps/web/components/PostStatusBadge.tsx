/**
 * Where a post is in its lifecycle, on the card.
 *
 * The library used to render one badge, "Published", off the `is_published`
 * boolean. That left four of the six statuses with nothing to say for
 * themselves, `ready` worst of all: the scheduler exists to produce it, it
 * means the post is due and waiting for a person, and it looked identical to a
 * draft nobody had touched in a month.
 *
 * The label and the tone both come from POST_LIFECYCLE rather than being
 * decided here, so a status added to the table appears on the card without
 * anyone remembering to come back to this file.
 */

import { statusSpec, type StatusSpec } from '@/lib/domain/post-lifecycle'
import { dueLabel } from './due-label'

/** One class set per tone. Deliberately not the brand accent: this is state, not emphasis. */
const TONE_CLASSES: Record<StatusSpec['tone'], string> = {
  neutral: 'bg-white/10 text-slate-300',
  pending: 'bg-sky-500/20 text-sky-300',
  active: 'bg-amber-500/20 text-amber-300',
  done: 'bg-emerald-500/20 text-emerald-400',
  error: 'bg-red-500/20 text-red-300',
}

export function PostStatusBadge({
  status,
  scheduledFor = null,
}: {
  status: unknown
  scheduledFor?: string | null
}) {
  const spec = statusSpec(status)
  const due = dueLabel(status, scheduledFor)

  return (
    <>
      <span className={`text-xs px-2 py-0.5 rounded-full ${TONE_CLASSES[spec.tone]}`}>
        {spec.label}
      </span>
      {due && (
        <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-slate-300">{due}</span>
      )}
    </>
  )
}
