import { RefreshCw } from 'lucide-react'
import type { LogItem } from './types'

function LogRow({ item }: { item: LogItem }) {
  const status =
    item.status === 'success' ? (
      <span className="text-emerald-400 font-medium">Success</span>
    ) : (
      <span className="text-red-400 font-medium">Error ({item.errorMessage || 'Failed'})</span>
    )

  return (
    <tr className="hover:bg-slate-900/40">
      <td className="p-3 text-slate-400 font-mono">
        {new Date(item.createdAt).toLocaleTimeString('en-GB')}
      </td>
      <td className="p-3 font-mono font-semibold text-cyan-300">{item.toolName}</td>
      <td className="p-3 text-slate-400 capitalize">{item.authType}</td>
      <td className="p-3 font-mono text-slate-300">{item.durationMs}ms</td>
      <td className="p-3">{status}</td>
    </tr>
  )
}

export function ExecutionLogsTab({
  logs,
  tool,
  setTool,
  status,
  setStatus,
  loading,
  refresh,
}: {
  logs: LogItem[]
  tool: string
  setTool: (value: string) => void
  status: string
  setStatus: (value: string) => void
  loading: boolean
  refresh: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Filter Tool:</span>
          <select
            value={tool}
            onChange={(event) => setTool(event.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-200 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
          >
            <option value="all">All Tools</option>
            <option value="list_stories">list_stories</option>
            <option value="generate_post">generate_post</option>
            <option value="roast_post">roast_post</option>
            <option value="schedule_post">schedule_post</option>
          </select>
          <span className="text-slate-400 ml-2">Status:</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-200 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
          >
            <option value="all">All</option>
            <option value="success">Success</option>
            <option value="error">Error</option>
          </select>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          className="flex items-center gap-1 text-slate-400 hover:text-slate-200 text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      <div className="border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-mono">
            <tr>
              <th className="p-3">Timestamp</th>
              <th className="p-3">Tool</th>
              <th className="p-3">Auth Type</th>
              <th className="p-3">Duration</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
            {logs.map((item) => (
              <LogRow key={item.id} item={item} />
            ))}
            {logs.length === 0 && (
              <tr>
                <td className="p-4 text-slate-500" colSpan={5}>
                  No Agent Operation calls have been recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
