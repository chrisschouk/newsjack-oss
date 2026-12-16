import type { AnalyticsData } from './types'

function Metric({ label, value, colour }: { label: string; value: string; colour: string }) {
  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
      <span className="text-[11px] text-slate-400">{label}</span>
      <p className={`text-2xl font-bold mt-1 ${colour}`}>{value}</p>
    </div>
  )
}

function metrics(analytics: AnalyticsData | null) {
  return [
    {
      label: 'Total Invocations',
      value: String(analytics?.totalCalls ?? 0),
      colour: 'text-slate-100',
    },
    {
      label: 'Success Rate',
      value: `${analytics?.successRate ?? 100}%`,
      colour: 'text-emerald-400',
    },
    {
      label: 'Avg Execution Time',
      value: `${analytics?.avgLatencyMs ?? 0}ms`,
      colour: 'text-cyan-300',
    },
    {
      label: 'Errors Encountered',
      value: String(analytics?.recentErrors ?? 0),
      colour: 'text-slate-300',
    },
  ]
}

export function AnalyticsTab({ analytics }: { analytics: AnalyticsData | null }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {metrics(analytics).map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
          Top Tools by Invocations
        </h3>
        <div className="space-y-2">
          {(analytics?.topTools ?? []).map((tool) => (
            <div
              key={tool.name}
              className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-3 flex items-center justify-between text-xs"
            >
              <span className="font-mono font-semibold text-cyan-300">{tool.name}</span>
              <div className="flex items-center gap-4 text-slate-400">
                <span>{tool.count} calls</span>
                {tool.errorCount > 0 && (
                  <span className="text-red-400">{tool.errorCount} errors</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
