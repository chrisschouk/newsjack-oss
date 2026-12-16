import type { Metadata } from 'next'
import Link from 'next/link'
import { AnswerEngineBand } from '@/components/site/AnswerEngineBand'
import { FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { ArrowRight, Zap, Flame } from 'lucide-react'
import { NEWSJACK_AUDIENCES } from '@/lib/newsjacking-pseo'
import { Footer } from '@/components/Footer'
import { SITE, pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'Newsjacking for the music industry: guides by role',
  description:
    'What newsjacking is and how music people do it, with a guide for each role: artists, labels, PR agencies, managers, pluggers, marketers, venues and sync.',
  path: '/newsjacking',
})

export default function NewsjackingHubPage() {
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: NEWSJACK_AUDIENCES.map((a, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: a.heading,
      url: `${SITE}/newsjacking/${a.slug}`,
    })),
  }

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <AnswerEngineBand
        page="guide"
        facts={{ feedCount: FEED_COUNT, scanMinutes: SCAN_INTERVAL_MINUTES }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemList) }}
      />

      <header className="border-b border-white/5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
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

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-14">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium mb-5">
            <Flame className="w-3.5 h-3.5" />
            Newsjacking guides
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
            <span className="gradient-text-white">Newsjacking for the music industry</span>
          </h1>
          <p className="text-xl text-slate-400">
            Breaking news is the cheapest reach there is, if you catch it in time. These guides show
            how each music role turns the day&apos;s story into timely coverage, posts and pitches.
          </p>
        </div>

        <div className="max-w-2xl mt-10 space-y-4 text-slate-300 leading-relaxed">
          <p>
            Newsjacking is the practice of responding to a breaking story while it is still moving,
            with a take only someone in your position could give. Done well, it buys reach that paid
            promotion cannot: the audience is already reading about the story, and an opinion from a
            working professional stands out against a feed of restated press releases. Done late or
            generically, it does nothing, and the window on most stories is hours, not days.
          </p>
          <p>
            These nine guides are written for the people who do that work in music: independent
            artists, record labels, music PR agencies, artist managers, playlist pitchers, radio
            promoters, music marketers, music tech founders, and sync and licensing teams. Each one
            covers the story types that role actually encounters, the angles that work for them, a
            short playbook, and the sources worth watching. If you are new to the whole idea, start
            with the guide for your own role, then read one adjacent to it: the angles overlap more
            than you might expect.
          </p>
          <p>
            If you would rather see it done first, the{' '}
            <Link
              href="/newsjacking/examples"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              newsjacking examples for music
            </Link>{' '}
            take ten kinds of music news hook and show the angle each one supports, and the{' '}
            <Link
              href="/briefings"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              daily music industry news briefing
            </Link>{' '}
            applies the same method to this morning&apos;s stories.
          </p>
          <p>
            For the underlying method, read{' '}
            <Link
              href="/free-playbook"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              the free newsjacking playbook
            </Link>
            , which sets out the four-signal scoring framework NewsJack uses to score every story
            from its {FEED_COUNT} feeds. And if you are weighing up monitoring tools, the{' '}
            <Link
              href="/alternatives"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              tool comparisons
            </Link>{' '}
            cover how a music-specific monitor differs from generic alerts and pitching databases.
          </p>
        </div>

        <h2 className="text-2xl font-bold text-white mt-14 mb-6">Choose your guide</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
          {NEWSJACK_AUDIENCES.map((a) => (
            <Link
              key={a.slug}
              href={`/newsjacking/${a.slug}`}
              className="glass-card p-6 group flex flex-col"
            >
              <h2 className="text-lg font-semibold text-white mb-1.5">{a.heading}</h2>
              <p className="text-sm text-slate-400 flex-1">{a.subhead}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-red-400 text-sm font-medium">
                Read the guide
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          ))}
        </div>

        <div className="glass-card p-6 mt-14 text-center">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">Stop watching the news yourself</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            NewsJack monitors the music news cycle 24/7, scores every story, and drafts a post in
            your voice the moment something breaks.
          </p>
          <Link href="/signup" className="btn-gradient btn-shimmer inline-flex items-center gap-2">
            Start free
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  )
}
