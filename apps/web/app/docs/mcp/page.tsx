import type { Metadata } from 'next'
import Link from 'next/link'
import { generateAllToolDocs } from '@/lib/mcp/documentation'
import {
  Terminal,
  Code2,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  CheckCircle,
  Copy,
  Layers,
  Sparkles,
  ExternalLink,
} from 'lucide-react'
import McpDocsClient from './McpDocsClient'
import { Footer } from '@/components/Footer'
import { pageMetadata } from '@/lib/seo'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'
import { LogoMark } from '@/components/LogoMark'

export const metadata: Metadata = pageMetadata({
  title: 'NewsJack MCP tool reference',
  description: `Reference for all ${MCP_TOOLS.length} NewsJack Model Context Protocol tools: parameter schemas, annotations and JSON-RPC examples for Claude, Cursor and ChatGPT.`,
  path: '/docs/mcp',
})

export default function McpDocsPage() {
  const tools = generateAllToolDocs()

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-cyan-500/30">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2">
              <LogoMark className="w-7 h-7" />
              <span className="font-bold text-lg tracking-tight text-slate-100">NewsJack</span>
            </Link>
            <div className="hidden md:flex items-center gap-1 text-xs text-slate-400">
              <span className="text-slate-600">/</span>
              <span className="text-cyan-400 font-medium">MCP Protocol Documentation</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/mcp"
              className="text-xs font-medium text-slate-400 hover:text-slate-200 transition px-3 py-1.5"
            >
              Agent Landing Page
            </Link>
            <Link
              href="/dashboard/settings"
              className="text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-3.5 py-1.5 rounded-lg transition"
            >
              Get API Key
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <div className="border-b border-slate-800/60 bg-gradient-to-b from-slate-900/40 to-slate-950 px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-500/30 text-cyan-400 text-xs font-medium mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>MCP Protocol Specification 2024-11-05 &bull; {tools.length} Live Tools</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-100">
            Model Context Protocol Reference
          </h1>
          <p className="mt-3 text-base sm:text-lg text-slate-400 max-w-3xl">
            Self-contained specifications, parameter schemas, store annotations, and JSON-RPC
            payloads for all NewsJack MCP tools. Compatible with Claude Desktop, Claude Code,
            Cursor, Windsurf, and OpenAI Custom GPTs.
          </p>

          <div className="mt-6 flex flex-wrap gap-4 text-xs">
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center gap-3">
              <span className="text-slate-400">HTTP Endpoint:</span>
              <code className="text-cyan-300 font-mono">POST https://newsjack.cc/api/mcp</code>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center gap-3">
              <span className="text-slate-400">CLI Package:</span>
              <code className="text-cyan-300 font-mono">npx newsjack-mcp mcp</code>
            </div>
          </div>
        </div>
      </div>

      {/* What these docs cover */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="max-w-3xl space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl font-bold text-slate-100">What these docs cover</h2>
          <p>
            This is the complete reference for all {tools.length} NewsJack MCP tools. Every tool
            page lists its purpose, its full parameter schema with types and required fields, its
            annotations, and a worked JSON-RPC request and response you can copy straight into a
            client. The tools fall into a handful of groups: story scanning and retrieval against
            the live music news cycle, relevance scoring, brand voice profiling, post drafting, and
            editorial roasting of a draft before it ships.
          </p>
          <p>
            They are written for developers wiring NewsJack into Claude Desktop, Claude Code,
            Cursor, Windsurf or a custom agent runtime, and for anyone auditing what the server can
            do before granting it access. Connect over HTTP at{' '}
            <code className="text-cyan-300 font-mono">POST https://newsjack.cc/api/mcp</code>, or
            run the CLI with <code className="text-cyan-300 font-mono">npx newsjack-mcp mcp</code>.
            The{' '}
            <Link
              href="/mcp"
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-4"
            >
              MCP landing page
            </Link>{' '}
            has a one-click configuration generator if you want a working config before reading the
            schemas.
          </p>
        </div>
      </div>

      {/* Interactive Tool Documentation Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <McpDocsClient tools={tools} />
      </div>

      <Footer />
    </div>
  )
}
