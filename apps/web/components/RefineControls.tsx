'use client'

/**
 * Refine controls — change a post after it has been written.
 *
 * Preset chips plus a free-text box, in that order, because the presets are the
 * tested path and the box is for what we did not anticipate. The presets come
 * from what actually went wrong in real output rather than from a list of
 * things an editor might want, which is why there is no "punch it up".
 *
 * The visual grammar copies ControlDials: pills on a recessed strip, one line
 * of explanation underneath. Lives here rather than in packages/ui because it
 * reads NewsJack's own preset list from lib/refine.ts.
 */

import { useState } from 'react'
import { Loader2, RotateCcw, Sparkles } from 'lucide-react'
import {
  REFINE_PRESETS,
  MAX_INSTRUCTION_LENGTH,
  refinesRemaining as remainingFor,
} from '@/lib/refine'

export interface RefineOutcome {
  content: string
  refineCount: number
  refinesRemaining: number
  slopBefore: { score: number; summary: string }
  slopAfter: { score: number; summary: string }
  canRevert: boolean
  dailyRemaining: number
}

export interface RefineControlsProps {
  contentId: string
  refineCount: number
  canRevert: boolean
  /** Called with the server's result so the parent can update its copy. */
  onRefined: (result: RefineOutcome) => void
  className?: string
}

function describeDelta(result: RefineOutcome): string {
  const before = result.slopBefore?.score ?? 0
  const after = result.slopAfter?.score ?? 0
  if (after < before) return `Slop score ${before} to ${after}.`
  if (after > before) {
    return `Slop score went up, ${before} to ${after}. Undo is there if you want it.`
  }
  return `Slop score unchanged at ${after}.`
}

export function RefineControls({
  contentId,
  refineCount,
  canRevert,
  onRefined,
  className = '',
}: RefineControlsProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [instruction, setInstruction] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [delta, setDelta] = useState<string | null>(null)
  // Only shown once it is low enough to matter. Nobody editing their own posts
  // in good faith gets near the ceiling, so surfacing it early would be noise.
  const [dailyLeft, setDailyLeft] = useState<number | null>(null)

  const remaining = remainingFor(refineCount)
  const spent = remaining === 0

  async function send(payload: Record<string, unknown>, busyKey: string) {
    setBusy(busyKey)
    setError(null)
    setDelta(null)
    try {
      const response = await fetch('/api/generate/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId, ...payload }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not refine this post')

      onRefined(data as RefineOutcome)
      setInstruction('')
      if (typeof data.dailyRemaining === 'number') setDailyLeft(data.dailyRemaining)
      if (!payload.revert) setDelta(describeDelta(data as RefineOutcome))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refine this post')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={`rounded-xl border border-white/10 bg-white/5 p-4 ${className}`}>
      <RefineHeader spent={spent} remaining={remaining} dailyLeft={dailyLeft} />
      <PresetButtons spent={spent} busy={busy} send={send} />
      <InstructionForm
        contentId={contentId}
        instruction={instruction}
        setInstruction={setInstruction}
        spent={spent}
        busy={busy}
        send={send}
      />
      <RefineStatus error={error} delta={delta} canRevert={canRevert} busy={busy} send={send} />
    </div>
  )
}

function RefineHeader({
  spent,
  remaining,
  dailyLeft,
}: {
  spent: boolean
  remaining: number
  dailyLeft: number | null
}) {
  return (
    <div className="flex items-center justify-between gap-3 mb-2.5">
      <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-200">
        <Sparkles className="w-4 h-4 text-brand-400" />
        Adjust this post
      </span>
      <span className="text-xs text-slate-500">
        {spent ? 'No changes left' : `${remaining} left`}
        {dailyLeft !== null && dailyLeft <= 5 && (
          <span className="text-amber-400"> · {dailyLeft} left today</span>
        )}
      </span>
    </div>
  )
}

type SendRefinement = (payload: Record<string, unknown>, busyKey: string) => Promise<void>

function PresetButtons({
  spent,
  busy,
  send,
}: {
  spent: boolean
  busy: string | null
  send: SendRefinement
}) {
  return (
    <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-950/60 border border-white/5">
      {REFINE_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          title={preset.hint}
          disabled={spent || busy !== null}
          onClick={() => send({ presetId: preset.id }, preset.id)}
          className="px-3 py-1.5 rounded-md text-sm text-slate-300 border border-transparent transition-colors hover:text-slate-100 hover:bg-white/5 disabled:opacity-40 disabled:hover:bg-transparent inline-flex items-center gap-1.5"
        >
          {busy === preset.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {preset.label}
        </button>
      ))}
    </div>
  )
}

function InstructionForm({
  contentId,
  instruction,
  setInstruction,
  spent,
  busy,
  send,
}: {
  contentId: string
  instruction: string
  setInstruction: (value: string) => void
  spent: boolean
  busy: string | null
  send: SendRefinement
}) {
  return (
    <form
      className="mt-2.5 flex gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (instruction.trim()) void send({ instruction: instruction.trim() }, 'free')
      }}
    >
      <label className="sr-only" htmlFor={`refine-${contentId}`}>
        What should change about this post?
      </label>
      <input
        id={`refine-${contentId}`}
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
        maxLength={MAX_INSTRUCTION_LENGTH}
        disabled={spent || busy !== null}
        placeholder="Or say what to change, e.g. cut the second paragraph"
        className="flex-1 min-w-0 rounded-lg bg-slate-950/60 border border-white/5 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 disabled:opacity-40"
      />
      <button
        type="submit"
        disabled={spent || busy !== null || !instruction.trim()}
        className="shrink-0 px-3 py-2 rounded-lg text-sm text-brand-300 border border-brand-500/30 bg-brand-500/15 disabled:opacity-40 inline-flex items-center gap-1.5"
      >
        {busy === 'free' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        Apply
      </button>
    </form>
  )
}

function RefineStatus({
  error,
  delta,
  canRevert,
  busy,
  send,
}: {
  error: string | null
  delta: string | null
  canRevert: boolean
  busy: string | null
  send: SendRefinement
}) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3 min-h-[1.25rem]">
      <p className="text-xs text-slate-500" role="status">
        {error ? <span className="text-red-400">{error}</span> : delta}
      </p>
      {canRevert && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => send({ revert: true }, 'revert')}
          className="shrink-0 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          {busy === 'revert' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5" />
          )}
          Back to the original
        </button>
      )}
    </div>
  )
}
