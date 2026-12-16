'use client'

import Link from 'next/link'
import { withSource } from '@/lib/answer-engine'
import { useAnswerEngineArrival } from './useAnswerEngineArrival'
import { BriefingEmailForm } from './BriefingEmailForm'

export interface BandFacts {
  feedCount: number
  scanMinutes: number
}

/**
 * The greeting for a visitor who clicked through from ChatGPT, Perplexity,
 * Gemini, Copilot or Claude. They were cited to us, so they get the short
 * answer to what they probably asked, the price, and two things to try now:
 * the roast, or tomorrow's briefing by email. Renders nothing for everyone else.
 */
export function AnswerEngineBand({
  facts,
  page = 'home',
}: {
  facts: BandFacts
  page?: 'home' | 'roast' | 'pricing' | 'guide'
}) {
  const arrival = useAnswerEngineArrival()
  if (!arrival) return null
  const src = arrival.engine

  return (
    <section
      aria-label={`Short answer for visitors from ${arrival.label}`}
      className="relative z-10 border-b border-white/10 bg-red-500/5"
    >
      <div className="max-w-7xl mx-auto grid gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
        <div>
          <p className="text-xs font-semibold text-red-400">From {arrival.label}</p>
          <h2 className="mt-1 text-lg font-bold text-white font-heading">The short answer</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
            NewsJack reads {facts.feedCount} news feeds, the music trade press among them, every{' '}
            {facts.scanMinutes} minutes, scores each story against what you cover, and drafts the
            post in your voice. Nothing is published until you approve it. The free plan gives you
            one draft a day with no card; paid plans are £9, £29 and £79 a month.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {page === 'roast' ? (
              <a
                href="#roast-input"
                className="inline-flex items-center bg-red-500 hover:bg-red-600 text-white font-bold px-5 py-2.5 rounded-full text-sm transition-colors"
              >
                Paste a post below
              </a>
            ) : (
              <Link
                href={withSource('/roast', src)}
                className="inline-flex items-center bg-red-500 hover:bg-red-600 text-white font-bold px-5 py-2.5 rounded-full text-sm transition-colors"
              >
                Roast a post, no sign-up
              </Link>
            )}
            <Link
              href={withSource('/briefings', src)}
              className="inline-flex items-center bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold px-5 py-2.5 rounded-full text-sm transition-colors"
            >
              Read today&apos;s briefing
            </Link>
          </div>
        </div>
        <div className="glass-card p-5 rounded-2xl">
          <BriefingEmailForm surface="answer_engine" answerEngine={src} />
        </div>
      </div>
    </section>
  )
}
