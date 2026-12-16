import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Flame, Zap } from 'lucide-react'
import { Footer } from '@/components/Footer'
import { EXAMPLES_FAQ, NEWS_HOOK_EXAMPLES } from '@/lib/newsjacking-examples'
import { NEWSJACK_AUDIENCES } from '@/lib/newsjacking-pseo'
import { FEED_COUNT, MUSIC_FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import {
  GUIDES_UPDATED,
  articleJsonLd,
  breadcrumbJsonLd,
  faqJsonLd,
  formatUkDate,
  pageMetadata,
} from '@/lib/seo'

const PATH = '/newsjacking/examples'
const TITLE = 'Newsjacking examples for music: 10 news hooks to use'
const DESCRIPTION =
  'Ten newsjacking examples for the music industry, from streaming rule changes to festival line-ups, with the angle each hook supports and how it goes wrong.'

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
  type: 'article',
})

const LINK = 'text-red-400 hover:text-red-300 underline underline-offset-4'

export default function NewsjackingExamplesPage() {
  const article = articleJsonLd({
    headline: 'Newsjacking examples for music PR',
    description: DESCRIPTION,
    path: PATH,
    image: '/newsjacking/opengraph-image',
    datePublished: GUIDES_UPDATED,
  })
  const breadcrumb = breadcrumbJsonLd([
    { name: 'NewsJack', path: '' },
    { name: 'Newsjacking', path: '/newsjacking' },
    { name: 'Examples', path: PATH },
  ])
  const guides = NEWSJACK_AUDIENCES.slice(0, 6)

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(EXAMPLES_FAQ)) }}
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

      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <nav className="text-sm text-slate-500 mb-6" aria-label="Breadcrumb">
          <Link href="/newsjacking" className="hover:text-slate-300">
            Newsjacking
          </Link>{' '}
          <span className="text-slate-600">/</span> <span className="text-slate-400">Examples</span>
        </nav>

        <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium mb-5">
          <Flame className="w-3.5 h-3.5" />
          Newsjacking guide
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
          <span className="gradient-text-white">Newsjacking examples for music PR</span>
        </h1>
        <p className="text-xl text-slate-400 mb-4">
          Ten music news hooks that come round again and again, and the angle each one supports.
        </p>
        <div className="flex items-center gap-3 text-xs text-slate-500 mb-8 border-b border-white/5 pb-4">
          <span>
            By{' '}
            <Link href="/about" className="hover:text-slate-300 underline underline-offset-2">
              Chris Schofield
            </Link>
          </span>
          <span>·</span>
          <span>
            Last updated: <time dateTime={GUIDES_UPDATED}>{formatUkDate(GUIDES_UPDATED)}</time>
          </span>
        </div>

        <div className="space-y-4 text-lg text-slate-300 leading-relaxed mb-12">
          <p>
            Newsjacking is posting a useful take on a news story while people are still reading
            about it. Most published newsjacking examples come from consumer brands reacting to
            sport or television. Music has its own news cycle, and it repeats: the same kinds of
            story break in the trade press every year, so you can learn the shape of each one and
            have an angle ready before it lands.
          </p>
          <p>
            Each hook below says what the story usually looks like, who has the standing to comment
            on it, one angle that works and the usual way it goes wrong. Where a recent, public
            example helps, it is named. The angles work as posts, as pitch hooks to journalists and
            as the opening line of a music press release.
          </p>
        </div>

        <h2 className="text-2xl font-bold text-white mb-6">Ten music news hooks</h2>
        <ol className="space-y-8 mb-14">
          {NEWS_HOOK_EXAMPLES.map((example, i) => (
            <li key={example.id} id={example.id} className="glass-card p-6">
              <h3 className="text-xl font-semibold text-white mb-3">
                {i + 1}. {example.hook}
              </h3>
              <dl className="space-y-3 text-slate-300 leading-relaxed">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    The story
                  </dt>
                  <dd>
                    {example.story}
                    {example.recent ? ` For example: ${example.recent}` : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Who it suits
                  </dt>
                  <dd>{example.suits}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-red-400">
                    An angle that works
                  </dt>
                  <dd className="text-white">{example.angle}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Where it goes wrong
                  </dt>
                  <dd>{example.risk}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>

        <section className="space-y-4 text-slate-300 leading-relaxed mb-14">
          <h2 className="text-2xl font-bold text-white">How to tell a hook is still worth it</h2>
          <p>
            A hook is worth using while new reporting on the story is still appearing and your angle
            has not already been made by someone with a bigger audience. Once the trade press has
            moved on, a late post reads as late however well it is written.
          </p>
          <p>
            NewsJack checks this for you. It reads {FEED_COUNT} news feeds every{' '}
            {SCAN_INTERVAL_MINUTES} minutes, {MUSIC_FEED_COUNT} of them music trade press and music
            news, and scores each story for relevance and urgency. You can see the method applied to
            today&apos;s stories in the{' '}
            <Link href="/briefings" className={LINK}>
              daily music industry news briefing
            </Link>
            , and test a draft against the live news cycle with the free{' '}
            <Link href="/roast" className={LINK}>
              LinkedIn post roast
            </Link>
            .
          </p>
        </section>

        <section className="mb-14">
          <h2 className="text-2xl font-bold text-white mb-4">Newsjacking guides by role</h2>
          <p className="text-slate-300 leading-relaxed mb-6">
            The hooks above apply differently depending on what you do. Each guide covers the
            stories that matter for one role.
          </p>
          <ul className="grid sm:grid-cols-2 gap-3">
            {guides.map((guide) => (
              <li key={guide.slug}>
                <Link
                  href={`/newsjacking/${guide.slug}`}
                  className="glass-card p-4 flex items-center justify-between group"
                >
                  <span className="text-white">{guide.heading}</span>
                  <ArrowRight className="w-4 h-4 text-red-400 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-slate-400">
            All nine are on the{' '}
            <Link href="/newsjacking" className={LINK}>
              newsjacking for the music industry
            </Link>{' '}
            page.
          </p>
        </section>

        <section className="mb-14">
          <h2 className="text-2xl font-bold text-white mb-6">Questions</h2>
          <dl className="space-y-6 text-slate-300 leading-relaxed">
            {EXAMPLES_FAQ.map((faq) => (
              <div key={faq.question}>
                <dt className="font-semibold text-white">{faq.question}</dt>
                <dd className="mt-2">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="glass-card p-6 text-center">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">Get the hook before everyone else</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            NewsJack reads the music trade press for you, scores each story for the people you work
            with and drafts the post in your voice. One Jack a day is free, with no card.
          </p>
          <Link href="/signup" className="btn-gradient btn-shimmer inline-flex items-center gap-2">
            Start free
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </article>

      <Footer />
    </div>
  )
}
