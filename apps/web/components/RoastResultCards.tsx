import Link from 'next/link'
import { Clock, TrendingUp } from 'lucide-react'
import type { RoastResult } from '@/lib/roast'
import { RoastShareActions } from './RoastShareActions'

const DIMENSIONS: { key: keyof RoastResult['scores']; label: string }[] = [
  { key: 'hook', label: 'Hook' },
  { key: 'brevity', label: 'Brevity' },
  { key: 'platform_fit', label: 'Platform fit' },
  { key: 'voice', label: 'Voice' },
  { key: 'trend_timeliness', label: 'Trend timeliness' },
]

const TIMELINESS_STYLES: Record<RoastResult['timeliness']['status'], string> = {
  fresh: 'bg-emerald-500/20 text-emerald-400',
  late: 'bg-orange-500/20 text-orange-400',
  'off-cycle': 'bg-slate-500/20 text-slate-400',
}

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

export function RoastScoreCard({
  roast,
  shareId,
  usage,
  className,
}: {
  roast: RoastResult
  shareId?: string | null
  usage?: { used: number; limit: number } | null
  className: string
}) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-4">
        <div className={`text-5xl font-bold ${overallColour(roast.overall_score)}`}>
          {roast.overall_score}
          <span className="text-xl text-slate-500">/100</span>
        </div>
        <div className="flex items-center gap-2">
          <TimelinessBadge status={roast.timeliness.status} />
          {usage && (
            <span className="text-sm text-slate-400">
              {usage.used} / {usage.limit} today
            </span>
          )}
        </div>
      </div>
      <p className="text-slate-200 leading-relaxed">{roast.verdict}</p>
      {shareId && (
        <div className="mt-5 pt-4 border-t border-white/10">
          <p className="text-sm text-slate-400 mb-3">Share your score</p>
          <RoastShareActions shareId={shareId} score={roast.overall_score} />
        </div>
      )}
    </div>
  )
}

function TimelinessBadge({ status }: { status: RoastResult['timeliness']['status'] }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${TIMELINESS_STYLES[status]}`}
    >
      <Clock className="w-3.5 h-3.5" />
      {status === 'off-cycle' ? 'Off cycle' : status}
    </span>
  )
}

export function RoastDimensions({ roast, className }: { roast: RoastResult; className: string }) {
  return (
    <div className={`${className} space-y-4`}>
      {DIMENSIONS.map(({ key, label }) => {
        const dimension = roast.scores[key]
        return (
          <div key={key}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium text-slate-200">{label}</span>
              <span className="text-sm text-slate-400">{dimension.score}/10</span>
            </div>
            <div className="h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${scoreColour(dimension.score)}`}
                style={{ width: `${dimension.score * 10}%` }}
              />
            </div>
            <p className="text-sm text-slate-400 mt-1">{dimension.comment}</p>
          </div>
        )
      })}
    </div>
  )
}

export function RoastTimeliness({
  roast,
  className,
  linkToStories = false,
}: {
  roast: RoastResult
  className: string
  linkToStories?: boolean
}) {
  return (
    <div className={className}>
      <h2 className="text-lg font-medium text-slate-100 flex items-center gap-2 mb-3">
        <TrendingUp className="w-5 h-5 text-brand-400" />
        News cycle check
      </h2>
      <p className="text-slate-300 mb-3">{roast.timeliness.comment}</p>
      <div className="space-y-1 text-sm text-slate-400">
        {roast.timeliness.matched_story && (
          <p>
            <span className="text-slate-500">Riding:</span> {roast.timeliness.matched_story}
          </p>
        )}
        {roast.timeliness.peaking_story && (
          <p>
            <span className="text-slate-500">Peaking now:</span> {roast.timeliness.peaking_story}{' '}
            {linkToStories && (
              <Link href="/dashboard/stories" className="text-brand-400 hover:text-brand-300">
                Find it in Stories →
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
