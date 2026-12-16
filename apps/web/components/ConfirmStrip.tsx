'use client'

/**
 * One way of asking "are you sure".
 *
 * There were two. `ContentCard` swaps its delete button for a Delete / Cancel
 * pair in place, which reads well and cannot be dismissed by muscle memory.
 * The sources screen used `window.confirm`, which blocks the page, cannot say
 * what it is about in more than a sentence of plain text, and on a Mac puts
 * the safe option where the destructive one usually sits.
 *
 * This is the first pattern, extracted. Each caller keeps its own trigger,
 * because a small icon button and a primary Save button should not be forced
 * into one shape; what they share is the question and the pair of answers.
 */

import { Loader2 } from 'lucide-react'

export function ConfirmStrip({
  question,
  confirmLabel,
  onConfirm,
  onCancel,
  busy = false,
  className = '',
}: {
  /** What is about to happen, in the reader's terms. */
  question: string
  /** Names the action, never "OK": the button should read as its consequence. */
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
  className?: string
}) {
  return (
    <div
      role="alertdialog"
      aria-label={question}
      className={`rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 ${className}`}
    >
      <p className="text-sm text-amber-100">{question}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/20 px-3 py-2 text-sm font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg px-3 py-2 text-sm text-slate-300 hover:text-slate-100 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
