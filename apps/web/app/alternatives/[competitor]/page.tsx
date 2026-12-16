import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Zap, Check, X, ShieldAlert } from 'lucide-react'
import { NEWSJACK_COMPETITORS, getCompetitor } from '@/lib/alternatives-pseo'
import { Footer } from '@/components/Footer'
import {
  GUIDES_UPDATED,
  articleJsonLd,
  breadcrumbJsonLd,
  faqJsonLd,
  formatUkDate,
  pageMetadata,
} from '@/lib/seo'

export const dynamicParams = false
export const revalidate = 86400

export function generateStaticParams() {
  return NEWSJACK_COMPETITORS.map((c) => ({ competitor: c.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ competitor: string }>
}): Promise<Metadata> {
  const { competitor } = await params
  const c = getCompetitor(competitor)
  if (!c) return { title: 'Not found' }
  return {
    ...pageMetadata({
      defaultImage: false,
      title: c.title,
      description: c.metaDescription,
      path: `/alternatives/${c.slug}`,
      type: 'article',
    }),
    twitter: { card: 'summary_large_image', title: c.heading, description: c.subhead },
  }
}

export default async function CompetitorComparisonPage({
  params,
}: {
  params: Promise<{ competitor: string }>
}) {
  const { competitor } = await params
  const c = getCompetitor(competitor)
  if (!c) notFound()
  const path = `/alternatives/${c.slug}`
  const jsonLd = articleJsonLd({ headline: c.heading, description: c.metaDescription, path })
  const breadcrumb = breadcrumbJsonLd([
    { name: 'NewsJack', path: '' },
    { name: 'Comparisons', path: '/alternatives' },
    { name: c.name, path },
  ])
  // Only because the same questions render visibly further down the page.
  const faqStructuredData = faqJsonLd(c.faqs)

  const related = c.related.map(getCompetitor).filter(Boolean) as NonNullable<
    ReturnType<typeof getCompetitor>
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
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
          <Link href="/alternatives" className="hover:text-slate-300">
            Comparisons
          </Link>{' '}
          <span className="text-slate-600">/</span> <span className="text-slate-400">{c.name}</span>
        </nav>

        {/* Hero */}
        <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium mb-5">
          <ShieldAlert className="w-3.5 h-3.5" />
          Product Comparison
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
          <span className="gradient-text-white">{c.heading}</span>
        </h1>
        <p className="text-xl text-slate-400 mb-4">{c.subhead}</p>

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

        <p className="text-lg text-slate-300 leading-relaxed mb-10">{c.intro}</p>

        {/* Stats Grid banner */}
        <h2 className="text-xl font-bold text-white mb-4">At a glance</h2>
        <div className="grid sm:grid-cols-3 gap-5 mb-12">
          {c.stats.map((stat) => (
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

        {/* Comparison Table */}
        <h2 className="text-2xl font-bold text-white mb-6">Side-by-Side Comparison</h2>
        <div className="overflow-x-auto border border-white/10 rounded-2xl mb-12">
          <table className="w-full text-left border-collapse bg-white/5">
            <thead>
              <tr className="border-b border-white/10 bg-white/5">
                <th className="p-4 text-sm font-semibold text-slate-300">Feature</th>
                <th className="p-4 text-sm font-semibold text-white">NewsJack</th>
                <th className="p-4 text-sm font-semibold text-slate-400">{c.name}</th>
              </tr>
            </thead>
            <tbody>
              {c.criteria.map((crit) => (
                <tr
                  key={crit.feature}
                  className="border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors"
                >
                  <td className="p-4 text-sm font-medium text-slate-200">{crit.feature}</td>
                  <td className="p-4 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium mb-1">
                      <Check className="w-4 h-4 shrink-0" />
                    </span>
                    <br />
                    {crit.newsjack}
                  </td>
                  <td className="p-4 text-sm text-slate-400">
                    <span className="inline-flex items-center gap-1.5 text-red-400 font-medium mb-1">
                      <X className="w-4 h-4 shrink-0" />
                    </span>
                    <br />
                    {crit.competitor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Detailed Feature Breakdown */}
        <h2 className="text-2xl font-bold text-white mb-6">Key Tradeoffs & Detailed Breakdown</h2>
        <div className="space-y-8 mb-12 bg-white/5 border border-white/10 p-6 sm:p-8 rounded-2xl">
          {c.criteria.map((crit) => (
            <div
              key={crit.feature}
              className="border-b border-white/10 pb-6 last:border-b-0 last:pb-0"
            >
              <h3 className="text-lg font-bold text-white mb-3">{crit.feature}</h3>
              <div className="grid sm:grid-cols-2 gap-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> NewsJack Advantage
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{crit.newsjack}</p>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-red-400 mb-2 flex items-center gap-1">
                    <X className="w-3.5 h-3.5" /> {c.name} Limit
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed">{crit.competitor}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Verdict */}
        <h2 className="text-2xl font-bold text-white mb-4">The Verdict</h2>
        <div className="glass-card p-6 bg-red-500/5 border border-red-500/20 rounded-2xl mb-12">
          <p className="text-slate-300 leading-relaxed">{c.verdict}</p>
        </div>

        {/* FAQs */}
        <h2 className="text-2xl font-bold text-white mb-6">Frequently Asked Questions</h2>
        <div className="space-y-4 mb-12">
          {c.faqs.map((faq) => (
            <div key={faq.question} className="glass-card p-5">
              <h3 className="text-lg font-semibold text-white mb-2">{faq.question}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="glass-card p-6 text-center bg-gradient-to-br from-red-500/10 via-rose-500/5 to-transparent border border-red-500/20">
          <h2 className="text-2xl font-bold mb-2">
            <span className="gradient-text">See what’s actually trending right now</span>
          </h2>
          <p className="text-slate-400 mb-5 max-w-xl mx-auto">
            Stop guessing if your angles fit the news. Paste your draft post into our free editor
            and get a blunt roast scored against music stories peaking today.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/roast" className="btn-gradient btn-shimmer inline-flex items-center gap-2">
              Roast my post — free
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/signup"
              className="text-slate-300 hover:text-white text-sm font-medium transition-colors"
            >
              Or start on the free plan →
            </Link>
          </div>
        </div>

        {/* Related Comparisons */}
        {related.length > 0 && (
          <div className="mt-12 pt-8 border-t border-white/5">
            <h2 className="text-lg font-semibold text-white mb-4">Other product comparisons</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/alternatives/${r.slug}`}
                  className="glass-card p-4 flex items-center justify-between group"
                >
                  <span className="text-slate-200">{r.heading}</span>
                  <ArrowRight className="w-4 h-4 text-red-400 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              ))}
            </div>
            <div className="mt-4">
              <Link
                href="/alternatives"
                className="text-red-400 text-sm font-medium hover:text-red-300"
              >
                See all product comparisons →
              </Link>
            </div>
          </div>
        )}
      </article>

      <Footer />
    </div>
  )
}
