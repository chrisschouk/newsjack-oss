'use client'

import Link from 'next/link'
import { Zap } from 'lucide-react'
import { SKILLS_PACK_URL } from '@/lib/links'

export function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="py-12 px-4 sm:px-6 lg:px-8 border-t border-white/5 bg-slate-950/80 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg text-white">NewsJack</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-sm">
            <Link
              href="/newsjacking"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Newsjacking guides
            </Link>
            <Link
              href="/newsjacking/examples"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Newsjacking examples
            </Link>
            <Link
              href="/alternatives"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Tool comparisons
            </Link>
            <Link
              href="/roast"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Roast my post
            </Link>
            <Link
              href="/free-playbook"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Free playbook
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Pricing
            </Link>
            <Link
              href="/mcp"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              MCP for agents
            </Link>
            <a
              href={SKILLS_PACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Free skills pack
            </a>
            <Link
              href="/briefings"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Music news briefings
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              About
            </Link>
            <Link
              href="/privacy"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Terms
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center min-h-11 text-slate-400 hover:text-white transition-colors"
            >
              Contact
            </Link>
          </div>

          <p className="text-slate-500 text-sm">
            © {currentYear} NewsJack. Built by{' '}
            <a
              href="https://totalaudiopromo.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              Total Audio Promo
            </a>
            .
          </p>
        </div>

        {/* Ecosystem Cross-Links */}
        <div className="mt-8 pt-6 border-t border-white/5 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 text-xs text-slate-400">
          <span className="text-slate-500 font-medium">From Total Audio Promo:</span>

          <a
            href="https://totalaudiopromo.com/?ref=newsjack"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-1.5 px-3 min-h-11 rounded-full bg-cyan-500/5 border border-cyan-500/10 text-cyan-400 hover:bg-cyan-500/10 hover:border-cyan-500/25 transition-all"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 group-hover:scale-125 transition-transform" />
            <span>TAP</span>
            <span className="text-slate-500 text-[10px]">
              music promotion for independent artists
            </span>
          </a>

          <a
            href="https://spotcheck.cc/?ref=newsjack"
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-1.5 px-3 min-h-11 rounded-full bg-emerald-500/5 border border-emerald-500/10 text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-500/25 transition-all"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 group-hover:scale-125 transition-transform" />
            <span>SpotCheck</span>
            <span className="text-slate-500 text-[10px]">
              check the playlists behind an artificial streaming warning
            </span>
          </a>
        </div>
      </div>
    </footer>
  )
}
