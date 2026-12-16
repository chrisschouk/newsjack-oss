import type { Metadata } from 'next'
import Link from 'next/link'
import { FEED_COUNT } from '@/lib/public-facts'
import { PlaybookCaptureForm } from '@/components/PlaybookCaptureForm'
import { Footer } from '@/components/Footer'

const SITE = 'https://newsjack.cc'

export const metadata: Metadata = {
  title: 'The Music PR Newsjacking Playbook, free to download',
  description:
    'The framework, the templates, and the stories that broke big in 2026. Free download from NewsJack. No signup wall.',
  alternates: { canonical: `${SITE}/free-playbook` },
  openGraph: {
    title: 'The Music PR Newsjacking Playbook: free',
    description:
      'Framework, templates, and case studies. The same scoring NewsJack runs daily, on a page.',
    url: `${SITE}/free-playbook`,
    type: 'website',
  },
}

export default function FreePlaybookPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'The Music PR Newsjacking Playbook',
    url: `${SITE}/free-playbook`,
    description:
      'The framework, the templates, and the stories that broke big in 2026. A free download from NewsJack.',
    isPartOf: { '@type': 'WebSite', name: 'NewsJack', url: SITE },
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white px-4 sm:px-6 lg:px-8 py-12">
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
          <p className="text-xs uppercase tracking-widest text-red-400 mb-3">
            Free download · May 2026
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            The Music PR Newsjacking Playbook
          </h1>
          <p className="text-slate-300 mt-4 text-lg leading-relaxed">
            The framework, the templates, and the stories that broke big in 2026. The same
            four-signal scoring NewsJack runs on every story from its {FEED_COUNT} feeds, distilled
            into something you can read in fifteen minutes and use the same day.
          </p>
        </header>

        <section className="mb-10 max-w-none space-y-4 text-slate-300 leading-relaxed">
          <p>
            This playbook is the written version of how NewsJack works. NewsJack scores every story
            from its {FEED_COUNT} feeds using four signals: relevance, urgency, viral potential, and
            first-mover advantage. The playbook explains each signal, how to weight them, and the
            quick tests that tell you whether a story is still worth riding before you draft
            anything.
          </p>
          <p>
            It is written for the people newsjacking actually helps in music: independent artists
            without a press team, label staff, publicists, artist managers, pluggers, and marketers.
            Nothing in it needs a paid tool to follow. If you want the process automated afterwards,
            NewsJack runs the same scoring every morning at 07:00 UTC, and the{' '}
            <Link
              href="/newsjacking"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              role-by-role newsjacking guides
            </Link>{' '}
            apply it to nine different jobs in the industry.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="text-2xl font-bold mb-5">What&apos;s inside</h2>
          <ul className="space-y-3">
            {[
              {
                title: 'The four-signal scoring framework',
                body: 'Relevance, urgency, viral potential, first-mover advantage. With weights, quick tests for each, and the formula NewsJack runs.',
              },
              {
                title: 'Eight case studies that worked',
                body: 'Real morning briefings from Jan-May 2026 with the angles that performed. Spotify royalty floor, Resident Advisor cuts, BBC Sounds personalisation, Wrapped 2026 announcement.',
              },
              {
                title: 'Five platform-specific templates',
                body: 'Label news, artist exit, platform change, regulatory or industry-data, viral moment. Drop placeholders, keep structure.',
              },
              {
                title: 'The twelve RSS sources we monitor',
                body: "Plus a Notion template you can copy in an afternoon. The mechanic isn't the moat, the scoring is.",
              },
              {
                title: "When newsjacking doesn't work",
                body: 'Three failure modes to avoid. The honest part most playbooks skip.',
              },
            ].map((item) => (
              <li key={item.title} className="bg-white/5 border border-white/10 rounded-xl p-5">
                <p className="font-bold text-white">{item.title}</p>
                <p className="text-slate-300 text-sm leading-relaxed mt-1">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10 p-8 rounded-2xl bg-gradient-to-b from-red-500/10 to-transparent border border-red-500/30">
          <h2 className="text-2xl font-bold mb-3">Download (no signup wall)</h2>
          <p className="text-slate-300 mb-5 leading-relaxed">
            Two free files. The PDF prints clean (9 pages, around 18,000 words). The markdown reads
            in any text editor.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/downloads/newsjack-playbook-2026-05.pdf"
              download
              className="inline-block bg-gradient-to-r from-red-500 to-rose-600 text-white px-6 py-3 rounded-full font-bold hover:opacity-90 transition-opacity"
            >
              ↓ Playbook (PDF, 9 pages)
            </a>
            <a
              href="/downloads/newsjack-playbook-2026-05.md"
              download
              className="inline-block bg-white/5 border border-white/10 text-white px-6 py-3 rounded-full font-bold hover:bg-white/10 transition-colors"
            >
              ↓ Markdown
            </a>
            <Link
              href="/briefings"
              className="inline-block bg-white/5 border border-white/10 text-white px-6 py-3 rounded-full font-bold hover:bg-white/10 transition-colors"
            >
              See daily briefings
            </Link>
          </div>
          <div className="mt-8 pt-6 border-t border-white/10">
            <p className="text-sm text-slate-400 mb-3 leading-relaxed">
              Want the next quarterly Playbook the day it lands? Email below, one note per quarter,
              no spam.
            </p>
            <PlaybookCaptureForm source="newsjack-quarterly-waitlist" />
          </div>
        </section>

        <section className="mb-10 p-8 rounded-2xl bg-white/5 border border-white/10">
          <h2 className="text-xl font-bold mb-2">
            Want it every morning instead of every quarter?
          </h2>
          <p className="text-slate-300 mb-5 leading-relaxed">
            NewsJack runs every morning at 07:00 UTC. Free tier sends three top-scored stories per
            day with the angles and timing already drafted. Pro tier (£29/month) covers unlimited
            stories, custom voice profile, all platforms.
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
