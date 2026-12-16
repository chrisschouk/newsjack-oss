'use client'

import { useState } from 'react'
import {
  Terminal,
  Check,
  Copy,
  Code2,
  Sparkles,
  Bot,
  Zap,
  Sliders,
  ExternalLink,
  Shield,
  Layers,
} from 'lucide-react'
import Link from 'next/link'
import { SKILLS_PACK_URL } from '@/lib/links'

type ClientTab =
  | 'claude-desktop'
  | 'claude-code'
  | 'cursor'
  | 'windsurf'
  | 'openai'
  | 'langchain'
  | 'curl'

export default function McpLandingClient() {
  const [activeTab, setActiveTab] = useState<ClientTab>('claude-desktop')
  const [apiKey, setApiKey] = useState('nj_ak_your_live_api_key')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text)
    setCopiedKey(id)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const configs: Record<
    ClientTab,
    { title: string; filename: string; snippet: string; instructions: string }
  > = {
    'claude-desktop': {
      title: 'Claude Desktop',
      filename: 'claude_desktop_config.json',
      snippet: `{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "${apiKey}"
      }
    }
  }
}`,
      instructions:
        'Paste this into your Claude Desktop configuration file (Settings > Developer > Edit Config).',
    },
    'claude-code': {
      title: 'Claude Code CLI',
      filename: '.mcp.json or terminal command',
      snippet: `# Add directly to Claude Code CLI session:
claude mcp add newsjack -- npx -y newsjack-mcp mcp

# Or add to project .mcp.json:
{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "${apiKey}"
      }
    }
  }
}`,
      instructions:
        'Run the command in your workspace or place the configuration file in your project root.',
    },
    cursor: {
      title: 'Cursor AI IDE',
      filename: '.cursor/mcp.json',
      snippet: `{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "${apiKey}"
      }
    }
  }
}`,
      instructions: 'Add this stdio adapter in Cursor MCP settings.',
    },
    windsurf: {
      title: 'Windsurf / Codeium',
      filename: '~/.codeium/windsurf/mcp_config.json',
      snippet: `{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "${apiKey}"
      }
    }
  }
}`,
      instructions:
        'Configure under Windsurf Cascade settings to give your assistant live music news capabilities.',
    },
    openai: {
      title: 'OpenAI / Custom GPT',
      filename: 'OpenAPI Specification & OAuth',
      snippet: `# OpenAPI Spec URL for Custom GPT Actions:
https://newsjack.cc/api/openapi.json

# OAuth 2.0 / 2.1 Configuration:
Authorization URL: https://newsjack.cc/api/auth/oauth/authorize
Token URL:         https://newsjack.cc/api/auth/oauth/token
Scope:             read:stories generate:posts roast:posts
Auth Type:         OAuth
Client Auth:       Send as Basic Auth header`,
      instructions:
        'Create a Custom GPT in ChatGPT, click "Create new action", and import the OpenAPI URL with OAuth.',
    },
    langchain: {
      title: 'LangChain / Python',
      filename: 'agent.py',
      snippet: `import asyncio
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

async def run():
    server_params = StdioServerParameters(
        command="npx",
        args=["-y", "newsjack-mcp", "mcp"],
        env={"NEWSJACK_API_KEY": "${apiKey}"}
    )
    async with stdio_client(server_params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            stories = await session.call_tool("list_stories", {"limit": 5})
            print(stories.content[0].text)

asyncio.run(run())`,
      instructions:
        'Use the official Python MCP SDK or LangChain MCP adapter to invoke NewsJack tools programmatically.',
    },
    curl: {
      title: 'HTTP JSON-RPC / cURL',
      filename: 'Terminal Request',
      snippet: `curl -X POST https://newsjack.cc/api/mcp \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "list_stories",
      "arguments": {
        "limit": 5,
        "min_relevance": 0.5
      }
    }
  }'`,
      instructions: 'Call the HTTP JSON-RPC endpoint from any HTTP client or backend service.',
    },
  }

  const current = configs[activeTab]

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 md:p-8 space-y-8 shadow-2xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <span>Configuration for your client</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Pick your client, paste your API key, copy the snippet.
          </p>
        </div>

        {/* API Key Input Customizer */}
        <div className="flex min-w-0 items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
          <span className="text-[11px] font-medium text-slate-400 shrink-0">Your key</span>
          <input
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="bg-transparent text-xs font-mono text-cyan-300 focus:outline-none w-full min-w-0 sm:w-56"
            placeholder="nj_ak_..."
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(configs) as ClientTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`text-xs font-medium px-4 py-2 rounded-xl transition ${
              activeTab === tab
                ? 'bg-cyan-500 text-slate-950 font-semibold shadow-md shadow-cyan-950/40'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 bg-slate-950/50 border border-slate-800/80'
            }`}
          >
            {configs[tab].title}
          </button>
        ))}
      </div>

      {/* Code Container */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span className="font-mono text-[11px] text-cyan-400">{current.filename}</span>
          <button
            onClick={() => copy(current.snippet, 'snippet-btn')}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 transition"
          >
            {copiedKey === 'snippet-btn' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedKey === 'snippet-btn' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="relative bg-slate-950 border border-slate-800 rounded-xl p-5 overflow-x-auto shadow-inner">
          <pre className="font-mono text-xs text-slate-300 leading-relaxed">{current.snippet}</pre>
        </div>

        <p className="text-xs text-slate-400 italic pt-1 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{current.instructions}</span>
        </p>
      </div>

      {/* Quick Links & Auth Notice */}
      <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs text-slate-300">
            <span className="font-semibold text-slate-100">Need an API key?</span>
            <p className="text-slate-400">
              Create one in dashboard settings, or sign in with OAuth from your client.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/settings/destinations"
            className="text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-3.5 py-2 rounded-lg transition shrink-0"
          >
            Create a key
          </Link>
          <Link
            href="/docs/mcp"
            className="text-xs font-medium text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 px-3.5 py-2 rounded-lg transition shrink-0"
          >
            Tool reference
          </Link>
          <a
            href={SKILLS_PACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 px-3.5 py-2 rounded-lg transition shrink-0"
          >
            Free skills pack
          </a>
        </div>
      </div>
    </div>
  )
}
