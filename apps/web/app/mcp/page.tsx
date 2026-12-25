import type { Metadata } from 'next'
import Link from 'next/link'
import {
  Terminal,
  Bot,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Code2,
  Layers,
  Cpu,
  Radio,
  BookOpen,
} from 'lucide-react'
import McpLandingClient from './McpLandingClient'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'
import { SKILLS_PACK_URL } from '@/lib/links'
import { FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { pageMetadata } from '@/lib/seo'
import { LogoMark } from '@/components/LogoMark'

export const metadata: Metadata = pageMetadata({
  title: 'NewsJack MCP server: music industry news for AI agents',
  absoluteTitle: true,
  description: `Connect the NewsJack MCP server to Claude, ChatGPT, Cursor or your own agent. ${MCP_TOOLS.length} tools to read scored music industry stories, draft posts and roast drafts, hosted or over stdio.`,
  path: '/mcp',
})

export default function McpLandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-cyan-500/30">
      {/* Navigation */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-bold text-lg tracking-tight text-slate-100">NewsJack</span>
            <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-cyan-950 border border-cyan-500/30 text-cyan-300">
              MCP
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <Link
              href="/docs/mcp"
              className="text-xs font-medium text-slate-400 hover:text-slate-200 transition"
            >
              Protocol Docs
            </Link>
            <Link
              href="/pricing"
              className="text-xs font-medium text-slate-400 hover:text-slate-200 transition hidden sm:inline"
            >
              Pricing
            </Link>
            <Link
              href="/signin"
              className="text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-4 py-2 rounded-xl transition shadow-lg shadow-cyan-950/40"
            >
              Get Connected
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative px-4 pt-16 pb-20 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-cyan-950/20 via-slate-950/50 to-slate-950 -z-10" />

        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/30 text-cyan-400 text-xs font-medium">
            <Bot className="w-3.5 h-3.5" />
            <span>Model Context Protocol server</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-100">
            Real-time music industry news for{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-200">
              AI agents and IDEs
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Plug live headline monitoring, relevance scoring, brand voice profiling, and editorial
            roasting directly into Claude Desktop, Claude Code, Cursor, Windsurf, or your autonomous
            agent runtime.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <Link
              href="#quickstart"
              className="inline-flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold px-6 py-3 rounded-xl transition shadow-lg shadow-cyan-950"
            >
              <span>Set up the server</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/docs/mcp"
              className="inline-flex items-center gap-2 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium px-6 py-3 rounded-xl transition"
            >
              <BookOpen className="w-4 h-4 text-cyan-400" />
              <span>Tool reference ({MCP_TOOLS.length} tools)</span>
            </Link>
          </div>
        </div>
      </section>

      {/* The free skills pack, for people who would rather run it themselves */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Rather run it yourself? The skills pack is free.
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              The prompts and scoring rules behind NewsJack as agent skills on GitHub, MIT licensed.
              No account needed; you bring the news sources and the model.
            </p>
          </div>
          <a
            href={SKILLS_PACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium px-5 py-2.5 rounded-xl transition"
          >
            Get the skills pack
          </a>
        </div>
      </section>

      {/* Interactive 1-Click Config Generator & Playground */}
      <section id="quickstart" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <McpLandingClient />
      </section>

      {/* Capabilities Overview */}
      <section className="border-t border-slate-800/80 bg-slate-900/30 py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-2">
              What your agent gets
            </h2>
            <p className="text-2xl sm:text-3xl font-bold text-slate-100">
              The same scanner, scorer and anti-slop check as the web app
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Radio className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">
                Scored stories every {SCAN_INTERVAL_MINUTES} minutes
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Reads {FEED_COUNT} feeds, Music Business Worldwide, Music Week and Billboard among
                them, and scores each story against your saved industries and keywords.
              </p>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-teal-950 border border-teal-500/30 flex items-center justify-center text-teal-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">Drafts that pass the slop check</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Deterministic post-processing eliminates AI buzzwords, enforces UK editorial
                standards, checks factual grounding, and respects your custom brand voice.
              </p>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">OAuth 2.1 or an API key</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Connect via native OAuth 2.1 PKCE with scoped user consents or mint persistent{' '}
                <code className="text-cyan-300">nj_ak_*</code> Bearer API keys with SHA-256
                validation.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Who this is for */}
      <section className="border-t border-slate-800/80 py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-4">
            Who the NewsJack MCP server is for
          </h2>
          <p>
            The server exposes the whole NewsJack pipeline as {MCP_TOOLS.length} tools over the
            Model Context Protocol: reading live music headlines from Music Business Worldwide,
            Music Week, Billboard and the rest of its {FEED_COUNT} feeds, scoring each story for
            relevance, urgency, viral potential and first-mover advantage, drafting posts against a
            saved brand voice profile, and roasting a draft against the live news cycle before it
            ships.
          </p>
          <p>
            It fits two kinds of user. If you work in music PR, labels, radio promotion, playlist
            pitching or artist management, it puts the morning news scan and the first draft inside
            the editor where you already write. If you build agents, it is a drop-in source of music
            industry signal: poll the day&apos;s stories, filter by relevance, and let the agent
            handle drafting and timing.
          </p>
          <p>
            Authentication runs over OAuth 2.1 with scoped user consent, or you can mint a
            persistent API key and authenticate with a Bearer header. The{' '}
            <Link
              href="/docs/mcp"
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-4"
            >
              full protocol documentation
            </Link>{' '}
            covers every tool, its parameter schema and JSON-RPC examples, and the{' '}
            <Link
              href="/pricing"
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-4"
            >
              pricing page
            </Link>{' '}
            covers the plans, from free to Agency at £79/month.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-12 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <LogoMark className="w-5 h-5" />
            <span className="font-semibold text-slate-200">NewsJack by Total Audio Promo</span>
            <span>&bull; UK &copy; 2026</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/docs/mcp" className="hover:text-slate-200 transition">
              Protocol documentation
            </Link>
            <Link href="/terms" className="hover:text-slate-200 transition">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-slate-200 transition">
              Privacy
            </Link>
            <Link
              href="/.well-known/mcp/server-card.json"
              className="text-cyan-400 hover:text-cyan-300 font-mono transition"
            >
              Server card (JSON)
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
