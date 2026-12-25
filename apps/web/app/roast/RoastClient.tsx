'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Flame, Linkedin, Loader2, Lock, Twitter } from 'lucide-react'
import type { RoastResult } from '@/lib/roast'
import { track } from '@/lib/analytics'
import { fireMetaEvent } from '@/lib/meta-pixel'
import { RoastDimensions, RoastScoreCard, RoastTimeliness } from '@/components/RoastResultCards'
import { useRoastWebMCPTool } from './webmcp-tool'
import { RoastNextSteps } from '@/components/site/RoastNextSteps'
import { useAnswerEngineArrival } from '@/components/site/useAnswerEngineArrival'
import type { AnswerEngineId } from '@/lib/answer-engine'
import { LogoMark } from '@/components/LogoMark'

export type Platform = 'twitter' | 'linkedin'
const POST_MAX_LENGTH = 3000
const PLATFORMS = [
  { id: 'twitter', name: 'X', icon: Twitter },
  { id: 'linkedin', name: 'LinkedIn', icon: Linkedin },
] as const

export interface PublicRoastResponse {
  success: boolean
  roast: RoastResult
  rewriteTruncated: boolean
  shareId: string | null
  watermark: string
  error?: string
}

export type RoastOutcome = { ok: true; data: PublicRoastResponse } | { ok: false; error: string }

/**
 * Real progress, not a scripted one. `stage` mirrors the server's own await
 * boundaries (see `RoastStreamEvent` in the API route) and `elapsedMs` is
 * wall-clock time on the one step that can genuinely run long: the editor
 * call. Measured directly on 11 Sep 2026, that call normally takes 15 to 33
 * seconds (the model's real generation speed, not a fault), so the UI names
 * what is happening and sets that expectation up front instead of showing
 * one static line for however long it turns out to take.
 */
export interface RoastProgress {
  stage: 'connecting' | 'news' | 'writing'
  elapsedMs: number
}

const INITIAL_PROGRESS: RoastProgress = { stage: 'connecting', elapsedMs: 0 }

type RoastStreamEvent =
  | { type: 'stage'; stage: 'news' | 'writing' }
  | { type: 'tick'; elapsedMs: number }
  | {
      type: 'result'
      success: true
      roast: RoastResult
      rewriteTruncated: boolean
      shareId: string | null
      watermark: string
    }
  | { type: 'error'; error: string }

function initialRequest(): { post: string; platform: Platform; auto: boolean } {
  const params = new URLSearchParams(window.location.search)
  const requested = params.get('platform')
  const platform = requested === 'linkedin' ? 'linkedin' : 'twitter'
  return {
    post: (params.get('post') || '').trim(),
    platform,
    auto: params.get('auto') === 'true',
  }
}

/**
 * Turns one streamed event into either progress or the settled response.
 * Returns null while the stream is still working, throws on a server error.
 */
function applyRoastEvent(
  event: RoastStreamEvent,
  onProgress: (progress: RoastProgress) => void
): PublicRoastResponse | null {
  if (event.type === 'stage') {
    onProgress({ stage: event.stage, elapsedMs: 0 })
    return null
  }
  if (event.type === 'tick') {
    onProgress({ stage: 'writing', elapsedMs: event.elapsedMs })
    return null
  }
  if (event.type === 'error') throw new Error(event.error)
  return {
    success: event.success,
    roast: event.roast,
    rewriteTruncated: event.rewriteTruncated,
    shareId: event.shareId,
    watermark: event.watermark,
  }
}

/** Applies each line of a chunk, returning the response as soon as one settles it. */
function consumeRoastLines(
  lines: string[],
  onProgress: (progress: RoastProgress) => void
): PublicRoastResponse | null {
  for (const line of lines) {
    if (!line.trim()) continue
    const settled = applyRoastEvent(JSON.parse(line) as RoastStreamEvent, onProgress)
    if (settled) return settled
  }
  return null
}

/** Reads the streamed newline-delimited events until the one that settles it. */
async function readRoastStream(
  response: Response,
  onProgress: (progress: RoastProgress) => void
): Promise<PublicRoastResponse> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Failed to roast post')

  const decoder = new TextDecoder()
  let buffer = ''

  for (;;) {
    const { value, done } = await reader.read()
    // A final line with no trailing newline is still a whole event, so the
    // buffer is flushed on `done` rather than dropped. Dropping it would report
    // a failure the server never sent and lose the conversion with it.
    if (done) return consumeRoastLines([buffer], onProgress) ?? failedRoast()

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    const settled = consumeRoastLines(lines, onProgress)
    if (settled) return settled
  }
}

function failedRoast(): never {
  throw new Error('Failed to roast post')
}

async function requestRoast(
  post: string,
  platform: Platform,
  source: string,
  onProgress: (progress: RoastProgress) => void,
  answerEngine: AnswerEngineId | null = null
) {
  track('roast_started', { platform, source, answer_engine: answerEngine })
  const response = await fetch('/api/roast/public', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ post, platform }),
  })

  if (!response.ok) {
    const data = await response.json().catch(() => ({}) as Partial<PublicRoastResponse>)
    const message = data.error || 'Failed to roast post'
    track('roast_failed', { platform, source, error: message, answer_engine: answerEngine })
    throw new Error(message)
  }

  try {
    const data = await readRoastStream(response, onProgress)
    track('roast_completed', {
      platform,
      source,
      score: data.roast.overall_score,
      answer_engine: answerEngine,
    })
    // The paid-social conversion: a stranger pasted a post and got a real verdict,
    // with no account and no card. It is the earliest honest activation in this
    // funnel and the only one a small Meta budget can gather enough of to learn
    // from. Lead is the standard event closest to what actually happened; the score
    // rides along so we can see whether quality correlates with signup later.
    // Inert until the pixel ID is set. Fires exactly once here, on the final
    // result event, never on a stage or heartbeat tick.
    //
    // Agent-driven roasts are excluded. A browser agent calling the in-page
    // roast_draft tool is not a person we can sell to, and feeding those to Meta
    // teaches the budget to chase agent traffic.
    if (source !== 'webmcp') {
      fireMetaEvent('Lead', {
        content_name: 'roast_completed',
        content_category: platform,
        value: data.roast.overall_score,
        currency: 'GBP',
      })
    }
    return data
  } catch (streamError) {
    const message = streamError instanceof Error ? streamError.message : 'Failed to roast post'
    track('roast_failed', { platform, source, error: message, answer_engine: answerEngine })
    throw streamError instanceof Error ? streamError : new Error(message)
  }
}

function usePublicRoast(answerEngine: AnswerEngineId | null) {
  // Read inside the callback, so an arrival detected after mount still counts.
  const engineRef = useRef(answerEngine)
  engineRef.current = answerEngine
  const [post, setPost] = useState('')
  const [platform, setPlatform] = useState<Platform>('twitter')
  const [result, setResult] = useState<PublicRoastResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<RoastProgress>(INITIAL_PROGRESS)
  const autoStarted = useRef(false)

  const run = useCallback(
    async (text: string, target: Platform, source = 'public'): Promise<RoastOutcome> => {
      if (!text.trim()) return { ok: false, error: 'Paste a post first.' }
      setLoading(true)
      setError(null)
      setResult(null)
      setProgress(INITIAL_PROGRESS)
      try {
        const response = await requestRoast(
          text.trim(),
          target,
          source,
          setProgress,
          engineRef.current
        )
        setResult(response)
        return { ok: true, data: response }
      } catch (roastError) {
        const message = roastError instanceof Error ? roastError.message : 'Failed to roast post'
        setError(message)
        return { ok: false, error: message }
      } finally {
        setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    const initial = initialRequest()
    setPost(initial.post)
    setPlatform(initial.platform)
    if (!initial.auto || !initial.post || autoStarted.current) return
    autoStarted.current = true
    void run(initial.post, initial.platform, 'public_auto')
  }, [run])

  function selectPlatform(value: Platform) {
    setPlatform(value)
    setResult(null)
  }

  /** Fill the form and roast, so a tool call is visible on the page as it runs. */
  function runWith(text: string, target: Platform, source: string): Promise<RoastOutcome> {
    setPost(text)
    setPlatform(target)
    return run(text, target, source)
  }

  return {
    post,
    setPost,
    platform,
    selectPlatform,
    result,
    loading,
    error,
    progress,
    roast: () => run(post, platform),
    runWith,
  }
}

export type PublicRoastController = ReturnType<typeof usePublicRoast>

export function RoastClient() {
  const arrival = useAnswerEngineArrival()
  const controller = usePublicRoast(arrival?.engine ?? null)
  useRoastWebMCPTool(controller)
  return (
    <div className="min-h-screen bg-slate-950 bg-mesh">
      <PublicNav />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <PublicHeading />
        <PublicRoastInput controller={controller} />
        <PublicResults result={controller.result} source={arrival?.engine ?? null} />
        <PublicFooter />
      </main>
    </div>
  )
}

function PublicNav() {
  return (
    <nav className="border-b border-white/10">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2">
          <LogoMark className="w-8 h-8" />
          <span className="font-bold text-lg text-white">NewsJack</span>
        </Link>
        <Link
          href="/signup"
          className="text-sm font-medium text-brand-400 hover:text-brand-300 transition-colors"
        >
          Sign up free →
        </Link>
      </div>
    </nav>
  )
}

function PublicHeading() {
  return (
    <div className="text-center mb-10">
      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm text-slate-300 mb-6">
        <Flame className="w-4 h-4 text-orange-400" />
        Free. No sign-up needed.
      </div>
      <h1 className="text-3xl sm:text-4xl font-bold text-white mb-4">
        Roast my LinkedIn <span className="gradient-text">post</span>
      </h1>
      <p className="text-slate-300 max-w-xl mx-auto">
        Paste your LinkedIn or X draft. A blunt editor scores the hook, brevity and voice, then
        checks it against current music-industry stories.
      </p>
    </div>
  )
}

/**
 * Measured against the live model on 11 Sep 2026 (both direct OpenRouter
 * calls and the real route, headers arrive in under 1.5s but the full
 * response regularly takes 20 to 33s to finish generating): a normal roast,
 * not a slow one. So the copy sets that expectation from the start instead
 * of implying a quick reply and then having to walk it back. Past this
 * point we switch to a plain "still going" line tied to real elapsed time,
 * for the rarer ones that run past the usual range.
 */
const LONG_WRITE_THRESHOLD_MS = 15000

function roastLoadingLabel(progress: RoastProgress): string {
  if (progress.stage === 'writing') {
    return progress.elapsedMs >= LONG_WRITE_THRESHOLD_MS
      ? 'Still working, thanks for hanging on...'
      : 'Your editor is scoring it, usually 15 to 30 seconds...'
  }
  if (progress.stage === 'news') return "Reading today's stories..."
  return 'Checking the news cycle...'
}

function PublicRoastInput({ controller }: { controller: ReturnType<typeof usePublicRoast> }) {
  return (
    <div id="roast-input" className="glass-card p-6 mb-6 scroll-mt-6">
      <div className="flex gap-2 mb-4" role="tablist" aria-label="Post platform">
        {PLATFORMS.map((option) => (
          <PlatformTab
            key={option.id}
            option={option}
            selected={controller.platform === option.id}
            select={controller.selectPlatform}
          />
        ))}
      </div>
      <textarea
        value={controller.post}
        onChange={(event) => controller.setPost(event.target.value.slice(0, POST_MAX_LENGTH))}
        rows={5}
        placeholder="Paste your draft post here..."
        aria-label="Draft post to roast"
        className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
      />
      <PublicCharacterCount platform={controller.platform} length={controller.post.length} />
      <button
        onClick={controller.roast}
        disabled={controller.loading || !controller.post.trim()}
        className="btn-gradient w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed font-medium"
      >
        {controller.loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            {roastLoadingLabel(controller.progress)}
          </>
        ) : (
          <>
            <Flame className="w-5 h-5" />
            Roast it
          </>
        )}
      </button>
      <PublicError error={controller.error} />
    </div>
  )
}

function PlatformTab({
  option,
  selected,
  select,
}: {
  option: (typeof PLATFORMS)[number]
  selected: boolean
  select: (platform: Platform) => void
}) {
  const state = selected
    ? 'bg-brand-600 text-white'
    : 'bg-white/10 text-slate-300 hover:bg-white/20'
  return (
    <button
      role="tab"
      aria-selected={selected}
      onClick={() => select(option.id)}
      className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${state}`}
    >
      <option.icon className="w-4 h-4" />
      {option.name}
    </button>
  )
}

function PublicCharacterCount({ platform, length }: { platform: Platform; length: number }) {
  const over = platform === 'twitter' && length > 280
  const platformCount = platform === 'twitter' ? `${length}/280 (X limit)` : `${length} characters`
  return (
    <div className="flex justify-between mt-1 mb-4 text-xs">
      <span className={over ? 'text-red-400' : 'text-slate-500'}>{platformCount}</span>
      <span className="text-slate-500">
        {length}/{POST_MAX_LENGTH}
      </span>
    </div>
  )
}

function PublicError({ error }: { error: string | null }) {
  if (!error) return null
  const offersSignup = error.toLowerCase().includes('sign up')
  return (
    <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
      {error}{' '}
      {offersSignup && (
        <Link href="/signup" className="underline hover:text-red-300">
          Create a free account
        </Link>
      )}
    </div>
  )
}

function PublicResults({
  result,
  source,
}: {
  result: PublicRoastResponse | null
  source: AnswerEngineId | null
}) {
  if (!result) return null
  const card = 'glass-card p-6'
  return (
    <div className="space-y-6">
      <RoastScoreCard roast={result.roast} shareId={result.shareId} className={card} />
      <RoastDimensions roast={result.roast} className={card} />
      <RoastTimeliness roast={result.roast} className={card} />
      <PublicRewrite result={result} />
      <p className="text-center text-xs text-slate-500">{result.watermark}</p>
      <RoastNextSteps shareId={result.shareId} source={source} />
    </div>
  )
}

function PublicRewrite({ result }: { result: PublicRoastResponse }) {
  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-medium text-slate-100 mb-3">Stronger version</h2>
      <p className="text-slate-200 whitespace-pre-wrap">{result.roast.rewrite}</p>
      {result.rewriteTruncated && <RewriteSignup />}
    </div>
  )
}

function RewriteSignup() {
  return (
    <div className="mt-4 p-5 rounded-xl bg-gradient-to-br from-brand-500/10 to-rose-500/5 border border-brand-500/20 text-center">
      <Lock className="w-5 h-5 text-brand-400 mx-auto mb-2" />
      <p className="text-slate-200 font-medium mb-1">The full rewrite is waiting for you</p>
      <p className="text-sm text-slate-400 mb-4">
        Free accounts get the complete rewrite, three roasts a day and a live feed of scored
        music-industry stories.
      </p>
      <Link
        href="/signup"
        className="btn-gradient inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium"
      >
        Get the full rewrite free
      </Link>
    </div>
  )
}

function PublicFooter() {
  return (
    <div className="mt-16 text-center text-sm text-slate-400">
      <p>
        NewsJack monitors music-industry news, scores every story and drafts your Jacks.{' '}
        <Link href="/" className="text-brand-400 hover:text-brand-300">
          See how it works →
        </Link>
      </p>
    </div>
  )
}
