/**
 * The two pills a story carries everywhere it is listed: how relevant the
 * engine scored it, and how urgent it is.
 *
 * Both were written out inline on the dashboard and again on the stories page,
 * and had already drifted: one drew a medium-urgency story blue and the other
 * grey, and a weak score had two different border colours. One table each,
 * so the same story reads the same on every screen.
 */

export type Urgency = 'critical' | 'high' | 'medium' | 'low'

const PILL = 'inline-flex items-center text-xs font-mono px-2.5 py-0.5 rounded-full border'

/** Ascending bands: the first threshold the score reaches wins. */
const RELEVANCE_BANDS: readonly { min: number; classes: string }[] = [
  { min: 0.7, classes: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' },
  { min: 0.4, classes: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400' },
  { min: 0, classes: 'bg-white/5 border-white/10 text-slate-400' },
]

const URGENCY_CLASSES: Record<Urgency, string> = {
  critical: 'bg-red-500/10 border-red-500/30 text-red-400',
  high: 'bg-orange-500/10 border-orange-500/30 text-orange-400',
  medium: 'bg-blue-500/10 border-blue-500/30 text-blue-400',
  low: 'bg-white/5 border-white/10 text-slate-400',
}

function isUrgency(value: unknown): value is Urgency {
  return typeof value === 'string' && value in URGENCY_CLASSES
}

export function RelevanceBadge({
  score,
  suffix = '',
  className = '',
}: {
  score: number | null | undefined
  /** e.g. " relevant" where the bare percentage needs a noun. */
  suffix?: string
  className?: string
}) {
  if (typeof score !== 'number') return null
  const band =
    RELEVANCE_BANDS.find((b) => score >= b.min) ?? RELEVANCE_BANDS[RELEVANCE_BANDS.length - 1]
  return (
    <span className={`${PILL} ${band.classes} ${className}`}>
      {Math.round(score * 100)}%{suffix}
    </span>
  )
}

export function UrgencyBadge({
  urgency,
  className = '',
}: {
  urgency: unknown
  className?: string
}) {
  if (!isUrgency(urgency)) return null
  return (
    <span className={`${PILL} uppercase tracking-wide ${URGENCY_CLASSES[urgency]} ${className}`}>
      {urgency}
    </span>
  )
}
