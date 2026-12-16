'use client'

/**
 * The post, in a box you can type in.
 *
 * Until this existed, changing one word meant regenerating the post or spending
 * a refine on a model rewrite, and on the free tier a generation is the whole
 * day's allowance. So this is not a convenience on that tier, it is the only
 * way most people have to iterate on a draft at all.
 *
 * Saves on blur rather than behind a button. A Save button asks the user to
 * remember to press it and then punishes them for navigating away; blur is when
 * they have finished with the box, which is exactly when the text is worth
 * keeping. Blur with nothing changed writes nothing.
 *
 * The two readouts underneath both inform and neither prevents. The character
 * count goes amber past the platform's limit and the slop score says what the
 * scorer found, and either way the Save still happens: the server stores what
 * was typed, unedited, and this component has no opinion about it.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { displayCharLimit, maxCharsFor } from '@/lib/formats'

export interface EditOutcome {
  content: string
  updatedAt: string | null
  refineCount: number
  canRevert: boolean
  slop: { score: number; density: number; summary: string }
  changed: boolean
}

export interface PostEditorProps {
  contentId: string
  /** The saved post. Changing it from outside (a refine) reseeds the box. */
  content: string
  platform: string
  format?: string | null
  /** Called with the server's result so the parent can update its copy. */
  onSaved: (result: EditOutcome) => void
  className?: string
}

function CharCount({
  length,
  limit,
  hardLimit,
}: {
  length: number
  limit: number
  hardLimit: number
}) {
  const overHard = length > hardLimit
  const tone = overHard ? 'text-red-400' : length > limit ? 'text-amber-400' : 'text-slate-500'

  return (
    <span className={`text-xs ${tone}`}>
      {length}/{limit}
      {overHard && ` · over the ${hardLimit} character ceiling, so this will not save`}
    </span>
  )
}

function SaveStatus({
  saving,
  error,
  saved,
}: {
  saving: boolean
  error: string | null
  saved: boolean
}) {
  if (saving) {
    return (
      <span className="inline-flex items-center gap-1.5 text-slate-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Saving
      </span>
    )
  }
  if (error) return <span className="text-red-400">{error}</span>
  if (saved) {
    return (
      <span className="inline-flex items-center gap-1.5 text-emerald-400">
        <Check className="w-3.5 h-3.5" />
        Saved
      </span>
    )
  }
  return <span className="text-slate-500">Edits save when you click away.</span>
}

function SlopReadout({ slop }: { slop: EditOutcome['slop'] | null }) {
  if (!slop) return null
  if (slop.score === 0) return <span className="text-xs text-emerald-400">Reads clean</span>

  return (
    <span className="text-xs text-slate-400" title={slop.summary}>
      Slop score {slop.score} · {slop.summary}
    </span>
  )
}

export function PostEditor({
  contentId,
  content,
  platform,
  format,
  onSaved,
  className = '',
}: PostEditorProps) {
  const [draft, setDraft] = useState(content)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slop, setSlop] = useState<EditOutcome['slop'] | null>(null)
  // What the server holds. Compared against on blur so leaving the box without
  // changing anything is free, and checked in the reseed effect below so a save
  // echoing its own text back never lands on top of newer keystrokes.
  const stored = useRef(content)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (content === stored.current) return
    stored.current = content
    setDraft(content)
    setSlop(null)
  }, [content])

  // Grow to fit. A fixed-height box on a newsletter deep-dive is a scrollbar
  // inside a scrollbar, which is how you lose track of your own paragraph.
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft])

  const save = useCallback(async () => {
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/content/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draft }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save your changes')

      stored.current = data.content
      setSlop(data.slop ?? null)
      setSaved(true)
      onSaved(data as EditOutcome)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your changes')
    } finally {
      setSaving(false)
    }
  }, [contentId, draft, onSaved])

  const limit = displayCharLimit(platform, format)
  const hardLimit = maxCharsFor(platform)

  return (
    <div className={className}>
      <label className="sr-only" htmlFor={`post-editor-${contentId}`}>
        Your post. It saves when you click away.
      </label>
      <textarea
        id={`post-editor-${contentId}`}
        ref={textareaRef}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          setSaved(false)
          setError(null)
        }}
        onBlur={() => {
          if (draft !== stored.current) save()
        }}
        spellCheck
        rows={4}
        className="w-full resize-none rounded-xl border border-white/10 bg-white/5 p-6 font-sans text-slate-200 leading-relaxed whitespace-pre-wrap focus:border-brand-500/50 focus:outline-none focus:ring-1 focus:ring-brand-500/40"
      />

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-xs" role="status">
          <SaveStatus saving={saving} error={error} saved={saved} />
        </span>

        <span className="inline-flex items-center gap-3">
          <SlopReadout slop={slop} />
          <CharCount length={draft.length} limit={limit} hardLimit={hardLimit} />
        </span>
      </div>
    </div>
  )
}
