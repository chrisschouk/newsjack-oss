import type { Metadata } from 'next'
import Link from 'next/link'
import { FEED_COUNT, MUSIC_FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { AnswerEngineBand } from '@/components/site/AnswerEngineBand'
import { ArrowRight, Zap, Flame } from 'lucide-react'
import { NEWSJACK_COMPETITORS } from '@/lib/alternatives-pseo'
import { Footer } from '@/components/Footer'
import { SITE, pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'Music PR tools compared: NewsJack and the alternatives',
  description:
    'How NewsJack compares with Google Alerts, BuzzSumo, Meltwater, Muck Rack and other music PR tools: what each does well and where it falls short for newsjacking.',
  path: '/alternatives',
})

export default function AlternativesHubPage() {
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: NEWSJACK_COMPETITORS.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.heading,
      url: `${SITE}/alternatives/${c.slug}`,
    })),
  }

  return (
    <div className="min-h-screen bg-[#060709] bg-mesh text-slate-100 font-sans">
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
            Product comparisons
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
            <span className="gradient-text-white">How NewsJack compares</span>
          </h1>
          <p className="text-xl text-slate-400">
            Music PR requires speed, context, and specialised sources. See how NewsJack compares to
            general-purpose monitoring tools and transactional artist pitching databases.
          </p>
        </div>

        <div className="max-w-2xl mt-10 space-y-4 text-slate-300 leading-relaxed">
          <p>
            Every comparison on this page asks the same question: can this tool get a music
            publicist from a breaking story to a post worth publishing, before the story stops
            moving? Generic alert tools find mentions. Pitching databases find contacts. Neither
            drafts the response, scores whether the story is still worth riding, or checks whether
            your draft sounds like it was written by someone who works in music.
          </p>
          <p>
            Each comparison covers what the alternative does well, where it falls short for
            newsjacking work, and what it costs you in time. NewsJack itself reads {FEED_COUNT}
            news feeds, {MUSIC_FEED_COUNT} of them music trade press and music news, scores every
            story on relevance, urgency, viral potential and first-mover advantage, and drafts the
            post in your voice. Plans start free, with paid tiers from £9/month.
          </p>
          <p>
            If you want the method before the tool, the{' '}
            <Link
              href="/newsjacking"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              newsjacking guides
            </Link>{' '}
            explain how each music role turns a breaking story into coverage, and the{' '}
            <Link
              href="/free-playbook"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              free playbook
            </Link>{' '}
            sets out the scoring framework in full.
          </p>
        </div>

        <h2 className="text-2xl font-bold text-white mt-14 mb-6">The comparisons</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
          {NEWSJACK_COMPETITORS.map((c) => (
            <Link
              key={c.slug}
              href={`/alternatives/${c.slug}`}
              className="glass-card p-6 group flex flex-col justify-between"
            >
              <div>
                <h2 className="text-lg font-semibold text-white mb-1.5">{c.heading}</h2>
                <p className="text-sm text-slate-400">{c.subhead}</p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-red-400 text-sm font-medium">
                Read comparison
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          ))}
        </div>

        <div className="glass-card p-6 mt-14 text-center">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">Test your post timeliness, free</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            Is your draft post actually riding a trending music story? Paste it into our free AI
            editor and get roasted against the live news cycle.
          </p>
          <Link href="/roast" className="btn-gradient btn-shimmer inline-flex items-center gap-2">
            Roast my post
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  )
}
