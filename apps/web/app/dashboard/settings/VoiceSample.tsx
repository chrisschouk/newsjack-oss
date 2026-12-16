'use client'

/**
 * The live sample post on the voice page.
 *
 * Voice was a form you filled in, saved, and then learned about the next
 * morning when a briefing arrived. This drafts a post from whatever is in the
 * form right now, through the same prompt builders and the same anti-slop gate
 * a real generation uses, so a change to the tone shows up in seconds.
 *
 * It writes nothing and spends no part of the daily generation allowance. The
 * server action says so and this panel repeats it, because a paid user on one
 * jack a day has to know that trying a tone is not what costs them the day.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { previewVoiceSample } from './voice-actions'
import { voiceSignature, type VoiceSampleInput } from './voice-sample'

/**
 * How long the form stays still before a sample is drawn. Long enough that
 * typing a sentence is one model call rather than forty.
 */
const DEBOUNCE_MS = 1500

interface VoiceSampleProps {
  /** The form as it stands. Read through a ref, so typing does not restart a call. */
  input: VoiceSampleInput
  /** False while the form has nothing in it that would shape a post. */
  ready: boolean
}

export function VoiceSample({ input, ready }: VoiceSampleProps) {
  const [sample, setSample] = useState<string | null>(null)
  const [story, setStory] = useState<{ title: string; source: string } | null>(null)
  const [slop, setSlop] = useState<{ score: number; summary: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const inputRef = useRef(input)
  inputRef.current = input

  // The signature of the form as it was when the panel first had something to
  // work with. Nothing is drafted until the user changes it or asks, so opening
  // the page does not cost a model call.
  const baselineRef = useRef<string | null>(null)
  const runIdRef = useRef(0)

  const signature = ready ? voiceSignature(input) : ''

  const run = useCallback(async () => {
    const id = ++runIdRef.current
    setLoading(true)
    setError(null)
    const result = await previewVoiceSample(inputRef.current)
    // A slower earlier call must not overwrite a later one's answer.
    if (id !== runIdRef.current) return
    setLoading(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setSample(result.sample ?? null)
    setStory(result.story ?? null)
    setSlop(result.slop ?? null)
  }, [])

  useEffect(() => {
    if (!signature) return
    if (baselineRef.current === null) {
      baselineRef.current = signature
      return
    }
    if (baselineRef.current === signature) return
    const timer = setTimeout(() => void run(), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [signature, run])

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-400" />
            Sample post in your voice
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            Written from an invented story on your beat, using the settings above before you
            save them. It costs you nothing from your daily jacks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void run()}
          disabled={!ready || loading}
          className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-sm text-slate-100 hover:border-white/20 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 shrink-0"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          {sample ? 'Draft another' : 'Draft a sample'}
        </button>
      </div>

      {story && (
        <p className="text-xs text-slate-500 mb-3">
          Sample story: {story.title} ({story.source}, invented for this preview)
        </p>
      )}

      <SamplePanelBody ready={ready} loading={loading} error={error} sample={sample} />

      {slop && sample && !loading && (
        <p className="text-xs text-slate-500 mt-3">
          Slop score {slop.score} ({slop.summary}). Same scorer that runs on every generation.
        </p>
      )}
    </div>
  )
}

/** The one part of the panel that swaps out, kept separate so each state reads plainly. */
function SamplePanelBody({
  ready,
  loading,
  error,
  sample,
}: {
  ready: boolean
  loading: boolean
  error: string | null
  sample: string | null
}) {
  if (!ready) {
    return (
      <p className="text-sm text-slate-500">
        Add a tone or one real post above and a sample appears here.
      </p>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-400 py-6">
        <Loader2 className="w-4 h-4 animate-spin" />
        Writing one in your voice
      </div>
    )
  }

  if (error) {
    return <p className="text-sm text-amber-300">{error}</p>
  }

  if (!sample) {
    return (
      <p className="text-sm text-slate-500">
        Press Draft a sample, or change anything above and one is written for you.
      </p>
    )
  }

  return (
    <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{sample}</p>
  )
}
