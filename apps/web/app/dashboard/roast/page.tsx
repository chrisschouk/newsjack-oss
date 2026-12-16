'use client'

import { useState } from 'react'
import { Check, Copy, Flame, Linkedin, Loader2, Twitter } from 'lucide-react'
import type { RoastResult } from '@/lib/roast'
import { PageHeader } from '@totalaudiopromo/ui/app'
import { track } from '@/lib/analytics'
import { RoastDimensions, RoastScoreCard, RoastTimeliness } from '@/components/RoastResultCards'

type Platform = 'twitter' | 'linkedin'
const POST_MAX_LENGTH = 3000
const PLATFORMS: { id: Platform; name: string; icon: typeof Twitter }[] = [
  { id: 'twitter', name: 'X', icon: Twitter },
  { id: 'linkedin', name: 'LinkedIn', icon: Linkedin },
]

export default function RoastPage() {
  const [post, setPost] = useState('')
  const [platform, setPlatform] = useState<Platform>('twitter')
  const [roast, setRoast] = useState<RoastResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [shareId, setShareId] = useState<string | null>(null)
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null)

  async function handleRoast() {
    if (!post.trim()) return
    setLoading(true)
    setError(null)
    setRoast(null)
    track('roast_started', { platform })
    try {
      const response = await fetch('/api/roast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post: post.trim(), platform }),
      })
      const data = await response.json()
      if (!response.ok) {
        track('roast_failed', { platform, error: data.error })
        throw new Error(data.error || 'Failed to roast post')
      }
      track('roast_completed', { platform, score: data.roast.overall_score })
      setRoast(data.roast)
      setShareId(data.shareId ?? null)
      setUsage(data.usage)
    } catch (roastError) {
      setError(roastError instanceof Error ? roastError.message : 'Failed to roast post')
    } finally {
      setLoading(false)
    }
  }

  async function copyRewrite() {
    if (!roast?.rewrite) return
    try {
      await navigator.clipboard.writeText(roast.rewrite)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (copyError) {
      console.error('Failed to copy rewrite:', copyError)
    }
  }

  return (
    <div className="max-w-3xl">
      <RoastHeading />
      <RoastInput
        post={post}
        platform={platform}
        loading={loading}
        error={error}
        setPost={setPost}
        setPlatform={(value) => {
          setPlatform(value)
          setRoast(null)
        }}
        submit={handleRoast}
      />
      <RoastResults
        roast={roast}
        shareId={shareId}
        usage={usage}
        copied={copied}
        copy={copyRewrite}
      />
    </div>
  )
}

function RoastHeading() {
  return (
    <PageHeader
      title={
        <span className="flex items-center gap-2">
          <Flame className="w-6 h-6 text-orange-400" />
          Post Roast
        </span>
      }
      description="Paste a draft Post and get it scored against editorial craft and the current news cycle before you publish."
    />
  )
}

function RoastInput({
  post,
  platform,
  loading,
  error,
  setPost,
  setPlatform,
  submit,
}: {
  post: string
  platform: Platform
  loading: boolean
  error: string | null
  setPost: (value: string) => void
  setPlatform: (value: Platform) => void
  submit: () => Promise<void>
}) {
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-4">
        {PLATFORMS.map((option) => (
          <PlatformButton
            key={option.id}
            option={option}
            selected={platform === option.id}
            select={setPlatform}
          />
        ))}
      </div>
      <div className="mb-4">
        <textarea
          value={post}
          onChange={(event) => setPost(event.target.value.slice(0, POST_MAX_LENGTH))}
          rows={6}
          placeholder="Paste your draft Post here..."
          aria-label="Draft Post to roast"
          className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
        />
        <CharacterCount platform={platform} length={post.length} />
      </div>
      <button
        onClick={submit}
        disabled={loading || !post.trim()}
        className="btn-gradient w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed font-medium"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Checking the news cycle...
          </>
        ) : (
          <>
            <Flame className="w-5 h-5" />
            Roast my Post
          </>
        )}
      </button>
      {error && (
        <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
          {error}
        </div>
      )}
    </>
  )
}

function PlatformButton({
  option,
  selected,
  select,
}: {
  option: (typeof PLATFORMS)[number]
  selected: boolean
  select: (value: Platform) => void
}) {
  const state = selected
    ? 'border-brand-500 bg-brand-500/10'
    : 'border-white/10 hover:border-white/20 bg-white/5'
  return (
    <button
      onClick={() => select(option.id)}
      className={`p-4 rounded-xl border-2 text-left transition-all ${state}`}
    >
      <option.icon className={`w-5 h-5 mb-1 ${selected ? 'text-brand-400' : 'text-slate-400'}`} />
      <div className={`font-medium ${selected ? 'text-brand-300' : 'text-slate-100'}`}>
        {option.name}
      </div>
    </button>
  )
}

function CharacterCount({ platform, length }: { platform: Platform; length: number }) {
  const over = platform === 'twitter' && length > 280
  const platformCount = platform === 'twitter' ? `${length}/280 (X limit)` : `${length} characters`
  return (
    <div className="flex justify-between mt-1 text-xs">
      <span className={over ? 'text-red-400' : 'text-slate-500'}>{platformCount}</span>
      <span className="text-slate-500">
        {length}/{POST_MAX_LENGTH}
      </span>
    </div>
  )
}

function RoastResults({
  roast,
  shareId,
  usage,
  copied,
  copy,
}: {
  roast: RoastResult | null
  shareId: string | null
  usage: { used: number; limit: number } | null
  copied: boolean
  copy: () => Promise<void>
}) {
  if (!roast) return null
  const card = 'glass-card p-6'
  return (
    <div className="mt-6 space-y-6">
      <RoastScoreCard roast={roast} shareId={shareId} usage={usage} className={card} />
      <RoastDimensions roast={roast} className={card} />
      <RoastTimeliness roast={roast} className={card} linkToStories />
      {roast.rewrite && <Rewrite roast={roast.rewrite} copied={copied} copy={copy} />}
    </div>
  )
}

function Rewrite({
  roast,
  copied,
  copy,
}: {
  roast: string
  copied: boolean
  copy: () => Promise<void>
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-medium text-slate-100">Stronger version</h2>
        <button
          onClick={copy}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors text-sm"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              Copy
            </>
          )}
        </button>
      </div>
      <div className="glass-card p-6">
        <pre className="whitespace-pre-wrap font-sans text-slate-200">{roast}</pre>
      </div>
    </div>
  )
}
