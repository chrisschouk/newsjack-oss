'use client'

/**
 * The body of an `error.tsx`, once.
 *
 * Three screens out of twelve had an error boundary. On the other nine a failed
 * fetch took out the whole dashboard shell, so the sidebar went with it and
 * there was no way back except the browser's back button.
 *
 * Next.js needs a distinct default export per route, so each `error.tsx` stays
 * a file of its own. What they share is this, and the rule about what to say:
 * name the screen that failed, say what is safe, and offer the retry that
 * `reset` actually performs.
 */

import { AlertTriangle } from 'lucide-react'

export function RouteError({
  title,
  detail,
  reset,
}: {
  /** Names the screen, so the message is not "something went wrong". */
  title: string
  /** What is safe. A reader's first question is whether they have lost anything. */
  detail: string
  reset: () => void
}) {
  return (
    <div className="glass-card p-12 text-center">
      <AlertTriangle className="w-12 h-12 text-orange-400 mx-auto mb-4" />
      <h2 className="text-xl font-semibold text-slate-100 mb-2">{title}</h2>
      <p className="text-slate-300 max-w-md mx-auto mb-6">{detail}</p>
      <button
        onClick={reset}
        className="btn-gradient inline-flex items-center gap-2 px-6 py-3 rounded-lg"
      >
        Try again
      </button>
    </div>
  )
}
