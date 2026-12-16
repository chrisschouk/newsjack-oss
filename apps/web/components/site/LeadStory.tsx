import Link from 'next/link'
import { Zap } from 'lucide-react'
import type { Briefing } from '@/lib/briefings-data'

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

/**
 * The lead story from the most recent published briefing, as the product
 * scored it. It took the place of an invented sample story in the hero card,
 * in the same card, and says which day it is from.
 */
export function LeadStory({ briefing }: { briefing: Briefing }) {
  const story = briefing.stories[0]
  if (!story) return null
  const angle = story.angles.find((a) => a.platform === 'linkedin') ?? story.angles[0]
  return (
    <div className="glass-card p-6 border border-white/10 rounded-3xl shadow-2xl">
      <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-red-500/20 border border-red-500/30 flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-red-400" />
          </div>
          <span className="text-sm font-bold text-white">
            Lead story, {formatDate(briefing.date)}
          </span>
        </div>
        <span className="text-[11px] font-semibold bg-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/30 whitespace-nowrap">
          From the published briefing
        </span>
      </div>

      <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold">
            {story.relevanceScore} relevance
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 font-semibold">
            {story.topicLabel}
          </span>
          <span className="text-xs text-slate-400">{story.source}</span>
        </div>
        <p className="text-sm font-bold text-white mb-1">{story.title}</p>
        <p className="text-xs text-slate-400 line-clamp-3">{story.summary}</p>
      </div>

      {angle && (
        <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 text-xs text-slate-300 leading-relaxed">
          <div className="text-[11px] text-slate-400 mb-1 font-semibold">
            Suggested {angle.platform === 'linkedin' ? 'LinkedIn' : 'X'} angle
          </div>
          <p className="line-clamp-5">{angle.text}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
        <Link
          href={`/briefings/${briefing.date}`}
          className="text-xs font-semibold text-red-400 hover:text-red-300 transition-colors"
        >
          Read the full briefing →
        </Link>
        <Link href="/roast" className="text-xs text-slate-400 hover:text-red-400 transition-colors">
          Got a draft of your own? Roast it →
        </Link>
      </div>
    </div>
  )
}
