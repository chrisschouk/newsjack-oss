import { BookOpen, ExternalLink, Terminal } from 'lucide-react'
import Link from 'next/link'

export function McpHeader() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-cyan-500/20 rounded-xl flex items-center justify-center text-cyan-400">
          <Terminal className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <span>Connect Claude and other AI tools</span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-cyan-950 border border-cyan-500/30 text-cyan-300">
              v0.2.0
            </span>
          </h2>
          <p className="text-xs text-slate-400">
            Draft, schedule and cancel posts from Claude Desktop or your terminal. Publishing stays
            behind a click here.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/docs/mcp"
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 transition bg-slate-950/60 border border-slate-800 px-3 py-1.5 rounded-lg"
        >
          <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
          <span>Tool Reference</span>
        </Link>
        <Link
          href="/mcp"
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition bg-slate-950/60 border border-slate-800 px-3 py-1.5 rounded-lg"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Agent Landing</span>
        </Link>
      </div>
    </div>
  )
}
