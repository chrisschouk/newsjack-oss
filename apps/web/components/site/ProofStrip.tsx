import type { PublicStats } from '@/lib/public-stats'
import { BRIEFING_SEND_UTC, FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'

interface Fact {
  figure: string
  label: string
}

/**
 * Four checkable facts in the stat-chip style the homepage already used. The
 * first is counted from the stories table within the last hour or so; the rest
 * come from the feed table and the cron schedule.
 */
export function ProofStrip({ stats }: { stats: PublicStats | null }) {
  const facts: Fact[] = [
    stats
      ? {
          figure: stats.storiesLast24h.toLocaleString('en-GB'),
          label: `stories read in the last 24 hours, from ${stats.sourcesLast24h} sources`,
        }
      : { figure: String(FEED_COUNT), label: 'news and trade-press feeds read' },
    { figure: `${SCAN_INTERVAL_MINUTES} min`, label: 'between scans, day and night' },
    { figure: BRIEFING_SEND_UTC, label: 'UTC, when the morning briefing goes out' },
    { figure: '0', label: 'posts sent without your say-so' },
  ]
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="flex flex-col-reverse rounded-xl bg-white/5 border border-white/10 p-4"
        >
          <dt className="text-xs text-slate-400 mt-1.5 font-medium leading-snug">{fact.label}</dt>
          <dd className="text-xl sm:text-2xl font-bold text-white font-mono leading-none">
            {fact.figure}
          </dd>
        </div>
      ))}
    </dl>
  )
}
