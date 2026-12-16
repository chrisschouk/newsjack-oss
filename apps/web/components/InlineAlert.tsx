/**
 * One way of telling somebody something went wrong.
 *
 * Billing was the only screen still using native `alert()`, four times, on the
 * two paths where money is involved. A browser alert is the wrong shape for
 * this in three ways: it blocks the page, it cannot be styled so it arrives
 * looking like a browser error rather than something NewsJack meant to say,
 * and it is gone the moment it is dismissed, so the reason a payment failed
 * cannot be re-read or copied.
 *
 * Every other screen already renders errors inline. This is that, as one
 * component, so the next screen does not invent a fifth version.
 */

import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'

export type AlertTone = 'error' | 'success' | 'info'

const TONES: Record<AlertTone, { icon: typeof AlertTriangle; classes: string; iconClass: string }> = {
  error: {
    icon: AlertTriangle,
    classes: 'bg-red-500/10 border-red-500/25 text-red-200',
    iconClass: 'text-red-400',
  },
  success: {
    icon: CheckCircle2,
    classes: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200',
    iconClass: 'text-emerald-400',
  },
  info: {
    icon: Info,
    classes: 'bg-white/5 border-white/10 text-slate-200',
    iconClass: 'text-slate-400',
  },
}

export function InlineAlert({
  tone = 'error',
  children,
  className = '',
}: {
  tone?: AlertTone
  children: React.ReactNode
  className?: string
}) {
  const { icon: Icon, classes, iconClass } = TONES[tone]

  return (
    <div
      // Errors announce; a success or a note should not interrupt what someone
      // is reading, so only the error tone is assertive.
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${classes} ${className}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
