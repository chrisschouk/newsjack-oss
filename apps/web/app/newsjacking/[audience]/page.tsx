import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Zap, Flame, Check, Radio } from 'lucide-react'
import { NEWSJACK_AUDIENCES, getAudience } from '@/lib/newsjacking-pseo'
import { Footer } from '@/components/Footer'
import {
  GUIDES_UPDATED,
  articleJsonLd,
  breadcrumbJsonLd,
  formatUkDate,
  pageMetadata,
} from '@/lib/seo'

/** "Music PR agencies" becomes "music PR agencies", keeping the acronym. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

export const dynamicParams = false
export const revalidate = 86400

export function generateStaticParams() {
  return NEWSJACK_AUDIENCES.map((a) => ({ audience: a.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ audience: string }>
}): Promise<Metadata> {
  const { audience } = await params
  const a = getAudience(audience)
  if (!a) return { title: 'Not found' }
  return {
    ...pageMetadata({
      defaultImage: false,
      title: a.title,
      description: a.metaDescription,
      path: `/newsjacking/${a.slug}`,
      type: 'article',
    }),
    twitter: { card: 'summary_large_image', title: a.heading, description: a.subhead },
  }
}

export default async function NewsjackingAudiencePage({
  params,
}: {
  params: Promise<{ audience: string }>
}) {
  const { audience } = await params
  const a = getAudience(audience)
  if (!a) notFound()
  const path = `/newsjacking/${a.slug}`
  const jsonLd = articleJsonLd({ headline: a.heading, description: a.metaDescription, path })
  const breadcrumb = breadcrumbJsonLd([
    { name: 'NewsJack', path: '' },
    { name: 'Newsjacking', path: '/newsjacking' },
    { name: a.audience, path },
  ])

  const related = a.related.map(getAudience).filter(Boolean) as NonNullable<
    ReturnType<typeof getAudience>
  >[]

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />

      {/* Nav */}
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
        {/* Breadcrumb */}
        <nav className="text-sm text-slate-500 mb-6" aria-label="Breadcrumb">
          <Link href="/newsjacking" className="hover:text-slate-300">
            Newsjacking
          </Link>{' '}
          <span className="text-slate-600">/</span>{' '}
          <span className="text-slate-400">{a.audience}</span>
        </nav>

        {/* Hero */}
        <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium mb-5">
          <Flame className="w-3.5 h-3.5" />
          Newsjacking guide
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
          <span className="gradient-text-white">{a.heading}</span>
        </h1>
        <p className="text-xl text-slate-400 mb-4">{a.subhead}</p>

        {/* Freshness date update */}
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

        <p className="text-lg text-slate-300 leading-relaxed mb-10">{a.intro}</p>

        {/* Stats Grid banner */}
        <h2 className="text-xl font-bold text-white mb-4">At a glance</h2>
        <div className="grid sm:grid-cols-3 gap-5 mb-12">
          {a.stats.map((stat) => (
            <div
              key={stat.label}
              className="glass-card p-5 bg-white/5 border border-white/10 rounded-2xl"
            >
              <div className="text-3xl font-extrabold text-red-400">{stat.value}</div>
              <div className="text-sm font-semibold text-white mt-1">{stat.label}</div>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">{stat.description}</p>
            </div>
          ))}
        </div>

        {/* Why it matters */}
        <h2 className="text-2xl font-bold text-white mb-3">
          Why it matters for {lowerFirst(a.audience)}
        </h2>
        <p className="text-slate-300 leading-relaxed mb-10">{a.why}</p>

        {/* Angles */}
        <h2 className="text-2xl font-bold text-white mb-5">Angles worth jumping on</h2>
        <div className="space-y-4 mb-10">
          {a.angles.map((ang) => (
            <div key={ang.trigger} className="glass-card p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-red-400 mb-2">
                <Radio className="w-3.5 h-3.5" />
                When this breaks
              </div>
              <p className="text-white font-medium mb-2">{ang.trigger}</p>
              <p className="text-slate-400 text-sm">
                <span className="text-slate-300 font-medium">Your move:</span> {ang.move}
              </p>
            </div>
          ))}
        </div>

        {/* Playbook */}
        <h2 className="text-2xl font-bold text-white mb-5">The playbook</h2>
        <ul className="space-y-3 mb-10">
          {a.playbook.map((step) => (
            <li key={step} className="flex items-start gap-3">
              <Check className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
              <span className="text-slate-300">{step}</span>
            </li>
          ))}
        </ul>

        {/* Signals */}
        <h2 className="text-2xl font-bold text-white mb-5">What to watch</h2>
        <div className="flex flex-wrap gap-2 mb-12">
          {a.signals.map((s) => (
            <span
              key={s}
              className="text-sm bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-slate-300"
            >
              {s}
            </span>
          ))}
        </div>

        {/* CTA */}
        <div className="glass-card p-6 text-center">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">NewsJack does the watching for you</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            It monitors the music news cycle 24/7, scores every story for relevance, and drafts a
            timely post in your own voice — so you catch the moment instead of missing it.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/signup"
              className="btn-gradient btn-shimmer inline-flex items-center gap-2"
            >
              Start free
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link href="/roast" className="text-slate-300 hover:text-white text-sm font-medium">
              Or roast your last post, free
            </Link>
          </div>
        </div>

        {/* Internal links */}
        {related.length > 0 && (
          <div className="mt-12 pt-8 border-t border-white/5">
            <h2 className="text-lg font-semibold text-white mb-4">
              Newsjacking for other music roles
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/newsjacking/${r.slug}`}
                  className="glass-card p-4 flex items-center justify-between group"
                >
                  <span className="text-slate-200">{r.heading}</span>
                  <ArrowRight className="w-4 h-4 text-red-400 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              ))}
            </div>
            <div className="mt-4">
              <Link
                href="/newsjacking"
                className="text-red-400 text-sm font-medium hover:text-red-300"
              >
                See all newsjacking guides →
              </Link>
            </div>
          </div>
        )}
      </article>

      <Footer />
    </div>
  )
}
