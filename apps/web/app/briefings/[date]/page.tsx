import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { AnswerEngineBand } from '@/components/site/AnswerEngineBand'
import { BriefingEmailForm } from '@/components/site/BriefingEmailForm'
import { FEED_COUNT, MUSIC_FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { listAllBriefings, getBriefingByDate } from '@/lib/briefings-server'
import { Footer } from '@/components/Footer'

const SITE = 'https://newsjack.cc'

export const dynamicParams = true
export const revalidate = 3600

export async function generateStaticParams() {
  const all = await listAllBriefings()
  return all.map((b) => ({ date: b.date }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string }>
}): Promise<Metadata> {
  const { date } = await params
  const briefing = await getBriefingByDate(date)
  if (!briefing) return { title: 'Briefing not found — NewsJack' }
  const url = `${SITE}/briefings/${briefing.date}`
  return {
    title: briefing.headline,
    description: briefing.intro.slice(0, 160),
    alternates: { canonical: url },
    // Each dated briefing shares the same boilerplate intro sentence and the
    // same "Posting window: Next 2 hours peak. Decay sharp after." line on
    // every story, across 100+ pages — a near-identical generated structure
    // that reads as thin content at scale. The index page stays indexable;
    // individual dates are kept crawlable (for the archive link graph and any
    // direct share) but out of the index (TOT-475, 9 Sep 2026).
    robots: { index: false, follow: true },
    openGraph: {
      title: briefing.headline,
      description: briefing.intro.slice(0, 200),
      url,
      type: 'article',
    },
  }
}

export default async function BriefingPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  const briefing = await getBriefingByDate(date)
  if (!briefing) notFound()
  const url = `${SITE}/briefings/${briefing.date}`

  // Google's Article rich result needs an image, and the publisher logo used
  // to point at /og.png, which has never existed on this site. The image is
  // this page's own Open Graph card; the logo is the same file the site-wide
  // Organization block already names.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: briefing.headline,
    image: [`${url}/opengraph-image`],
    datePublished: briefing.date,
    dateModified: briefing.date,
    author: { '@type': 'Organization', name: 'NewsJack', url: SITE },
    publisher: {
      '@type': 'Organization',
      name: 'NewsJack',
      logo: { '@type': 'ImageObject', url: `${SITE}/favicon.svg` },
    },
    description: briefing.intro,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    isPartOf: { '@type': 'WebSite', name: 'NewsJack', url: SITE },
  }

  const formatDate = (date: string) => {
    const d = new Date(date)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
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
          href="/briefings"
          className="text-red-400 text-sm font-medium hover:text-red-300 transition-colors"
        >
          ← All briefings
        </Link>

        <header className="mt-10 mb-12 pb-8 border-b border-white/10">
          <p className="text-xs uppercase tracking-widest text-slate-500 mb-3">
            Daily briefing · {formatDate(briefing.date)}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{briefing.headline}</h1>
          <p className="text-slate-300 mt-4 text-lg leading-relaxed">{briefing.intro}</p>
        </header>

        <div className="space-y-12">
          {briefing.stories.map((story, idx) => (
            <article key={story.id} className="border-l-2 border-red-500/40 pl-6 sm:pl-8">
              <div className="flex items-center gap-2 mb-3 text-xs">
                <span className="text-slate-500 font-medium">{idx + 1}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-medium ${
                    story.urgency === 'high' || story.urgency === 'critical'
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-slate-700/40 text-slate-300'
                  }`}
                >
                  {story.urgency}
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-emerald-400">Score {story.relevanceScore}</span>
                <span className="text-slate-500">· Viral {story.viralPotential}</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-white mb-3 leading-snug">
                {story.title}
              </h2>
              {story.summary && (
                <p className="text-slate-300 leading-relaxed mb-3">{story.summary}</p>
              )}
              <p className="text-sm text-slate-500 mb-6">
                Source:{' '}
                <a
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white"
                >
                  {story.source}
                </a>
                {' · '}
                {/* A label, not a link. This pointed at /topics/<slug>, which
                    has never been a route: production served a 404 for every
                    topic on the public briefing, the most-read page NewsJack
                    has. Topic pages may be worth building; until they are,
                    saying the topic beats linking to nothing. */}
                <span className="text-slate-400">{story.topicLabel}</span>
              </p>

              {story.angles.find((a) => a.platform === 'twitter') && (
                <div className="bg-white/5 rounded-xl p-5 border border-white/10 mb-3">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-2">
                    Twitter angle
                  </p>
                  <p className="text-slate-200 text-sm leading-relaxed">
                    {story.angles.find((a) => a.platform === 'twitter')?.text}
                  </p>
                </div>
              )}

              {story.angles.find((a) => a.platform === 'linkedin') && (
                <div className="bg-white/5 rounded-xl p-5 border border-white/10 mb-3">
                  <p className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-2">
                    LinkedIn angle
                  </p>
                  <p className="text-slate-200 text-sm leading-relaxed">
                    {story.angles.find((a) => a.platform === 'linkedin')?.text}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 mt-3">
                <p className="text-xs text-slate-500">
                  <span className="font-medium text-slate-400">Posting window:</span>{' '}
                  {story.postingWindow}
                </p>
                <Link
                  href={`/dashboard/content/generate?${new URLSearchParams({
                    title: story.title,
                    summary: story.summary.slice(0, 300),
                    src: story.source,
                    url: story.sourceUrl,
                  }).toString()}`}
                  className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors text-sm font-medium"
                >
                  Draft this post →
                </Link>
              </div>
            </article>
          ))}
        </div>

        <section className="mt-16 p-8 rounded-2xl bg-gradient-to-b from-red-500/10 to-transparent border border-red-500/30">
          <h2 className="text-2xl font-bold mb-3">Get tomorrow&apos;s briefing in your inbox</h2>
          <p className="text-slate-300 mb-5 leading-relaxed">
            NewsJack scores every story from its {MUSIC_FEED_COUNT} music feeds each morning and
            surfaces the five worth posting about. Leave your email and the lead story arrives each
            morning, no account needed. Paid plans get the whole briefing.
          </p>
          <BriefingEmailForm surface="briefings" compact />
          <p className="mt-4 text-sm text-slate-400">
            Want it scored for your own artists and drafted in your voice?{' '}
            <Link
              href="/signup"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              Start free
            </Link>
            .
          </p>
        </section>

        <Footer />
      </div>
    </main>
  )
}
