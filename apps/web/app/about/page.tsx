import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Zap } from 'lucide-react'
import { Footer } from '@/components/Footer'
import { CHROME_STORE_URL, SKILLS_PACK_URL } from '@/lib/links'
import {
  BRIEFING_SEND_UTC,
  FEED_COUNT,
  INDUSTRY_COUNT,
  MUSIC_FEED_COUNT,
  SCAN_INTERVAL_MINUTES,
} from '@/lib/public-facts'
import { ORG_ID, SITE, founder, pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  title: 'About NewsJack: who builds it and why',
  description:
    'NewsJack is a newsjacking tool for music PR, built by Chris Schofield at Total Audio Promo, a UK music PR company. What it does, who makes it and how to reach us.',
  path: '/about',
})

const LINK = 'text-red-400 hover:text-red-300 underline underline-offset-4'

export default function AboutPage() {
  const aboutPage = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    url: `${SITE}/about`,
    name: 'About NewsJack',
    about: { '@id': ORG_ID },
    mainEntity: founder,
  }

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPage) }}
      />

      <header className="border-b border-white/5">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl text-white">NewsJack</span>
          </Link>
          <Link href="/signup" className="btn-gradient px-4 py-2 text-sm">
            Start free
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-6">
          <span className="gradient-text-white">About NewsJack</span>
        </h1>

        <div className="space-y-4 text-lg text-slate-300 leading-relaxed">
          <p>
            NewsJack is a{' '}
            <Link href="/" className={LINK}>
              newsjacking tool for the music industry
            </Link>
            . It reads {FEED_COUNT} news feeds every {SCAN_INTERVAL_MINUTES} minutes,{' '}
            {MUSIC_FEED_COUNT} of them music trade press and music news, scores each story for the
            artists and clients you work with, and drafts a post in your voice. Nothing is published
            until you approve it.
          </p>
          <p>
            It lives at newsjack.cc. Other things share the name, including a BBC radio comedy show,
            an MIT Media Lab project and the marketing word &ldquo;newsjack&rdquo; itself. This
            NewsJack is the software.
          </p>
        </div>

        <section className="mt-12 space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl font-bold text-white">Who builds it</h2>
          <p>
            NewsJack is built by Chris Schofield at{' '}
            <a href="https://totalaudiopromo.com" className={LINK}>
              Total Audio Promo
            </a>
            , a UK music PR company. Every morning we were scanning the trade press for stories our
            artists could react to, then racing to draft posts before the moment passed. NewsJack is
            the tool we built for that job, and we use it every day for our own clients.
          </p>
          <p>
            The first draft that proved the idea went out on 20 August 2026. NewsJack flagged the
            morning&apos;s radio trade story and drafted the take, Chris rewrote the opening line
            and posted it, and it reached 336 impressions against a range of 12 to 83 for everything
            he wrote by hand that fortnight.
          </p>
        </section>

        <section className="mt-12 space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl font-bold text-white">What you can use for free</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>
              The{' '}
              <Link href="/briefings" className={LINK}>
                daily music industry news briefing
              </Link>
              , scored each morning, with the lead story emailed at {BRIEFING_SEND_UTC} UTC if you
              ask for it.
            </li>
            <li>
              The{' '}
              <Link href="/roast" className={LINK}>
                LinkedIn post roast
              </Link>
              , which scores a draft and checks whether its story is still moving.
            </li>
            <li>
              The{' '}
              <Link href="/newsjacking" className={LINK}>
                newsjacking guides
              </Link>{' '}
              and{' '}
              <Link href="/newsjacking/examples" className={LINK}>
                newsjacking examples
              </Link>{' '}
              for each music role.
            </li>
            <li>
              The open-source{' '}
              <a href={SKILLS_PACK_URL} className={LINK}>
                NewsJack skills pack
              </a>{' '}
              for running the method in your own coding agent, and the{' '}
              <a href={CHROME_STORE_URL} className={LINK}>
                NewsJack Chrome extension
              </a>
              .
            </li>
          </ul>
          <p>
            The hosted product covers {INDUSTRY_COUNT} industries and has a free plan with one Jack
            a day. The paid plans are on the{' '}
            <Link href="/pricing" className={LINK}>
              pricing page
            </Link>
            . Agents can use it through the{' '}
            <Link href="/mcp" className={LINK}>
              NewsJack MCP server
            </Link>
            .
          </p>
        </section>

        <section className="mt-12 space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl font-bold text-white">Sister products</h2>
          <p>
            Total Audio Promo also makes{' '}
            <a href="https://totalaudiopromo.com/?ref=newsjack" className={LINK}>
              TAP
            </a>
            , music promotion for independent artists, and{' '}
            <a href="https://spotcheck.cc/?ref=newsjack" className={LINK}>
              SpotCheck
            </a>
            , which checks the playlists behind an artificial streaming warning.
          </p>
        </section>

        <div className="glass-card p-6 mt-14 text-center">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">Talk to us</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            Questions, agency plans or a feed we should be reading.
          </p>
          <Link href="/contact" className="btn-gradient btn-shimmer inline-flex items-center gap-2">
            Contact NewsJack
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  )
}
