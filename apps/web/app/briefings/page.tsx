import type { Metadata } from 'next'
import Link from 'next/link'
import { AnswerEngineBand } from '@/components/site/AnswerEngineBand'
import { BriefingEmailForm } from '@/components/site/BriefingEmailForm'
import { FEED_COUNT, MUSIC_FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { listAllBriefings } from '@/lib/briefings-server'
import { Footer } from '@/components/Footer'
import { SITE, pageMetadata } from '@/lib/seo'

export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'Daily music industry news briefing, scored for posting',
  description:
    "Today's music industry news, scored. Each morning NewsJack publishes the top five stories from the music trade press, with an X and a LinkedIn angle for each. Free.",
  path: '/briefings',
})

export default async function BriefingsIndex() {
  const all = await listAllBriefings()
  const formatDate = (date: string) => {
    const d = new Date(date)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'NewsJack daily briefings',
    url: `${SITE}/briefings`,
    numberOfItems: all.length,
    itemListElement: all.map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE}/briefings/${b.date}`,
      name: b.headline,
    })),
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white px-4 sm:px-6 lg:px-8 py-12">
      <div className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-12 mb-8">
        <AnswerEngineBand
          page="guide"
          facts={{ feedCount: FEED_COUNT, scanMinutes: SCAN_INTERVAL_MINUTES }}
        />
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="max-w-3xl mx-auto">
        <Link
          href="/"
          className="text-red-400 text-sm font-medium hover:text-red-300 transition-colors"
        >
          ← NewsJack
        </Link>

        <header className="mt-10 mb-12 pb-8 border-b border-white/10">
          <p className="text-xs font-semibold text-slate-400 mb-3">Daily briefings</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Music industry news, scored and posted before the conversation moves on
          </h1>
          <p className="text-slate-300 mt-4 text-lg leading-relaxed">
            Each morning NewsJack scores every story from its {MUSIC_FEED_COUNT} music feeds for
            relevance, urgency and viral potential. The top five make the briefing, each with an X
            and a LinkedIn angle and the window before the conversation moves on.
          </p>
        </header>

        <section className="mb-12 space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-xl font-bold text-white">How the briefing is put together</h2>
          <p>
            The scanner reads {FEED_COUNT} news feeds every {SCAN_INTERVAL_MINUTES} minutes. Each
            story gets a relevance score, a viral-potential score and an urgency rating, and the
            five that score highest make the morning briefing. Every story carries the source link,
            so you can read the original before you post about it.
          </p>
          <p>
            The angles are a starting point, written in a neutral house voice. If you want them in
            your own voice and scored for your artists or clients, that is what{' '}
            <Link href="/" className="text-red-400 hover:text-red-300 underline underline-offset-4">
              NewsJack the newsjacking tool
            </Link>{' '}
            does. For worked examples of turning a headline into a post, read the{' '}
            <Link
              href="/newsjacking/examples"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              newsjacking examples for music
            </Link>
            .
          </p>
        </section>

        <section className="mb-12 p-6 rounded-2xl bg-gradient-to-b from-red-500/10 to-transparent border border-red-500/30">
          <h2 className="text-xl font-bold mb-2">Get tomorrow&apos;s lead story by email</h2>
          <p className="text-slate-300 mb-4 text-sm leading-relaxed">
            The top story from tomorrow&apos;s briefing, with the angle and the posting window.
            Free, no account.
          </p>
          <BriefingEmailForm surface="briefings" compact />
        </section>

        <ul className="space-y-6">
          {all.map((b) => (
            <li key={b.date}>
              <Link
                href={`/briefings/${b.date}`}
                className="block bg-white/5 hover:bg-white/10 transition-colors border border-white/10 rounded-xl p-6"
              >
                <p className="text-xs uppercase tracking-widest text-slate-500 mb-2">
                  {formatDate(b.date)} · {b.stories.length} stories
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-white leading-snug mb-2">
                  {b.headline}
                </h2>
                <p className="text-slate-400 text-sm leading-relaxed line-clamp-2">{b.intro}</p>
              </Link>
            </li>
          ))}
        </ul>

        <section className="mt-16 p-8 rounded-2xl bg-gradient-to-b from-red-500/10 to-transparent border border-red-500/30">
          <h2 className="text-2xl font-bold mb-3">Get briefings the moment they&apos;re scored</h2>
          <p className="text-slate-300 mb-5 leading-relaxed">
            The briefing is scored at 07:00 UTC every day. A free account gives you one Jack a day
            from the live feed, scored for the industry you choose, with no card and no end date.
          </p>
          <Link
            href="/signup"
            className="inline-block bg-gradient-to-r from-red-500 to-rose-600 text-white px-6 py-3 rounded-full font-bold hover:opacity-90 transition-opacity"
          >
            Start free
          </Link>
        </section>

        <Footer />
      </div>
    </main>
  )
}
