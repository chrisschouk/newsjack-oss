import Link from 'next/link'

export function QuickConnectTab() {
  return (
    <div className="space-y-4 text-xs">
      <p className="text-slate-300">
        Copy and paste this snippet into your <code>claude_desktop_config.json</code> or IDE MCP
        settings:
      </p>

      <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-cyan-300 overflow-x-auto">
        {`{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "nj_ak_YOUR_API_KEY"
      }
    }
  }
}`}
      </pre>

      <div className="flex items-center justify-between pt-2">
        <span className="text-slate-400">Want a Cursor or direct HTTP connection?</span>
        <Link href="/mcp#quickstart" className="text-cyan-400 hover:text-cyan-300 font-medium">
          View all 7 connection guides &rarr;
        </Link>
      </div>
    </div>
  )
}
