import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Flame, Clock } from 'lucide-react'
import { getSharedRoast } from '@/lib/roast-share'
import type { RoastResult } from '@/lib/roast'
import { RoastShareActions } from '@/components/RoastShareActions'
import { LogoMark } from '@/components/LogoMark'

export const dynamic = 'force-dynamic'

const dimensionLabels: { key: keyof RoastResult['scores']; label: string }[] = [
  { key: 'hook', label: 'Hook' },
  { key: 'brevity', label: 'Brevity' },
  { key: 'platform_fit', label: 'Platform fit' },
  { key: 'voice', label: 'Voice' },
  { key: 'trend_timeliness', label: 'Trend timeliness' },
]

function scoreColour(score: number): string {
  if (score >= 7) return 'bg-emerald-500'
  if (score >= 4) return 'bg-orange-500'
  return 'bg-red-500'
}

function overallColour(score: number): string {
  if (score >= 70) return 'text-emerald-400'
  if (score >= 40) return 'text-orange-400'
  return 'text-red-400'
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ shareId: string }>
}): Promise<Metadata> {
  const { shareId } = await params
  const shared = await getSharedRoast(shareId)
  if (!shared) return { title: 'Roast scorecard' }
  return {
    title: `This post scored ${shared.overall_score}/100 — Roast My Post`,
    description: shared.roast.verdict,
    robots: { index: false },
  }
}

export default async function SharedRoastPage({
  params,
}: {
  params: Promise<{ shareId: string }>
}) {
  const { shareId } = await params
  const shared = await getSharedRoast(shareId)
  if (!shared) notFound()

  const { roast } = shared
  const postExcerpt =
    shared.post.length > 240 ? `${shared.post.slice(0, 240).trimEnd()}…` : shared.post

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh">
      <nav className="border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <LogoMark className="w-8 h-8" />
            <span className="font-bold text-lg text-white">NewsJack</span>
          </Link>
          <Link
            href="/roast"
            className="text-sm font-medium text-brand-400 hover:text-brand-300 transition-colors"
          >
            Roast your own post →
          </Link>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm text-slate-300">
            <Flame className="w-4 h-4 text-orange-400" />
            Roast scorecard
          </div>
        </div>

        <div className="glass-card p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className={`text-6xl font-bold ${overallColour(shared.overall_score)}`}>
              {shared.overall_score}
              <span className="text-2xl text-slate-500">/100</span>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium bg-white/10 text-slate-300 capitalize">
              <Clock className="w-3.5 h-3.5" />
              {roast.timeliness.status === 'off-cycle' ? 'Off cycle' : roast.timeliness.status}
            </span>
          </div>
          <blockquote className="border-l-2 border-white/20 pl-4 text-slate-400 text-sm whitespace-pre-wrap mb-4">
            {postExcerpt}
          </blockquote>
          <p className="text-slate-200 leading-relaxed">{roast.verdict}</p>
        </div>

        <div className="glass-card p-6 space-y-4 mb-8">
          {dimensionLabels.map(({ key, label }) => {
            const dim = roast.scores[key]
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-200">{label}</span>
                  <span className="text-sm text-slate-400">{dim.score}/10</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${scoreColour(dim.score)}`}
                    style={{ width: `${dim.score * 10}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        {roast.rewrite && (
          <div className="glass-card p-6 mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Flame className="w-4 h-4 text-brand-400" />
              <span className="text-xs font-bold uppercase tracking-widest text-brand-400">
                The sharper version
              </span>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-slate-200 leading-relaxed">
              {roast.rewrite}
            </pre>
          </div>
        )}

        <div className="glass-card p-6 mb-8 text-center">
          <p className="text-sm text-slate-400 mb-3">Share this scorecard</p>
          <div className="flex justify-center">
            <RoastShareActions shareId={shareId} score={shared.overall_score} />
          </div>
        </div>

        <div className="glass-card p-8 text-center">
          <h2 className="text-xl font-semibold text-white mb-2">
            Would your post survive the roast?
          </h2>
          <p className="text-slate-400 mb-6 max-w-md mx-auto">
            Free AI critique scored against what&apos;s actually trending in the music industry
            right now. No signup needed.
          </p>
          <Link
            href="/roast"
            className="btn-gradient inline-flex items-center gap-2 px-8 py-3 rounded-xl font-medium"
          >
            <Flame className="w-5 h-5" />
            Roast my post
          </Link>
        </div>

        <p className="mt-8 text-center text-xs text-slate-500">Scored by newsjack.cc/roast</p>
      </main>
    </div>
  )
}
