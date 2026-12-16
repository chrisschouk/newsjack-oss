import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Zap, Radio, Clock } from 'lucide-react'
import { Footer } from '@/components/Footer'

/**
 * Advertorial for cold paid traffic. Names the symptom, then sends the click to the
 * free "Roast My Post" tool rather than a signup form. There are no customer
 * testimonials yet, so the check itself has to do the convincing.
 *
 * Kept out of the index because it exists for paid traffic. Organic visitors should
 * land on the real /newsjacking guides or /pricing.
 *
 * Angle: anyone who sees a story break at 9am and posts a take at 4pm, by which
 * point it has already had its news cycle. Three CTAs (top, mid, end) rather than
 * one, all pointed at the free roast so a reader who is ready to act at any point
 * in the page can.
 *
 * Audience follows the repositioning recorded in the vault on 29 Aug 2026: solo
 * founders, niche creators, consultants, B2B marketers and domain specialists
 * posting on X, LinkedIn and Substack. The music PR ICP was retired across the
 * portfolio on 29 July 2026, and that review found that pigeonholing NewsJack as
 * music PR shrinks the addressable market by roughly 95% while targeting an ICP
 * that was deliberately dropped.
 *
 * Two earlier drafts of this page got that wrong, first as music PR only and then
 * as "music, media and creative". The opening scene stays specific because a page
 * addressed to everybody converts worse, but the reader it addresses is someone
 * whose posting competes with billable work, not a publicist with a roster.
 */
export const metadata: Metadata = {
  title: 'Why your newsjack post lands seven hours late',
  description:
    'A story breaks at nine. Your post goes out at four, because you were doing the work that pays. By then it has already had its news cycle. Here is what to do about that, and a free way to check your last post against it.',
  robots: { index: false, follow: false },
}

const ROAST_URL = 'https://newsjack.cc/roast'

// Pass ad params through to the free roast tool so the funnel stays attributable end to end.
const FORWARDED = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
]

function roastHref(searchParams: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams()
  for (const k of FORWARDED) {
    const v = searchParams[k]
    if (typeof v === 'string' && v) params.set(k, v)
  }
  const qs = params.toString()
  return qs ? `${ROAST_URL}?${qs}` : ROAST_URL
}

function TopNav() {
  return (
    <header className="border-b border-white/5">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-xl text-white">NewsJack</span>
        </Link>
      </div>
    </header>
  )
}

function RoastCta({ href, heading, body }: { href: string; heading: string; body: string }) {
  return (
    <section className="glass-card p-6 sm:p-8 text-center my-10">
      <h2 className="text-2xl font-bold mb-2">
        <span className="gradient-text">{heading}</span>
      </h2>
      <p className="text-slate-400 mb-5 max-w-xl mx-auto">{body}</p>
      <Link href={href} className="btn-gradient btn-shimmer inline-flex items-center gap-2">
        Roast your last post, free
        <ArrowRight className="w-5 h-5" />
      </Link>
    </section>
  )
}

export default async function NewsjackingAdvertorial({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const href = roastHref(await searchParams)

  return (
    <div className="min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <TopNav />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <header className="mb-10">
          <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-full text-xs font-medium mb-5">
            <Clock className="w-3.5 h-3.5" />
            Reactive posting, without the morning scroll
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
            <span className="gradient-text-white">
              The story broke at nine. You posted at four.
            </span>
          </h1>
          <p className="text-xl text-slate-400">
            By then someone with more time has already had the take, collected the replies, and
            moved on. You were doing the work that actually pays.
          </p>
        </header>

        <article className="space-y-10">
          <section>
            <p className="text-slate-300 leading-relaxed mb-4">
              It is not that you had nothing to say. You had the better view, because you do this
              for a living and they were commentating. You just found out late, somewhere between a
              client call and a deploy.
            </p>
            <p className="text-slate-300 leading-relaxed">
              Then there is the part nobody counts. Reading the piece properly. Working out which
              bit is actually new. Writing something that sounds like you rather than like everyone
              else in the replies. By four o&apos;clock it goes out into a timeline that has already
              had the conversation, and it reads like it.
            </p>
          </section>

          <RoastCta
            href={href}
            heading="See how a post reads once the moment has passed"
            body="Paste your last newsjack post and get a blunt read on hook, brevity, and voice, plus whether the story it rides is still moving or already flat. Free, no account."
          />

          <section>
            <h2 className="text-2xl font-bold text-white mb-3">
              Newsjacking has a shelf life, not a queue
            </h2>
            <p className="text-slate-300 leading-relaxed mb-4">
              A story does not sit still waiting for you to be free. It gets picked up, argued with,
              and buried by the next thing, usually inside a few hours. A take that would have
              looked sharp at ten looks like catching up by four, because everyone who was going to
              say the obvious thing already has.
            </p>
            <p className="text-slate-300 leading-relaxed">
              The fix is not writing faster under pressure. It is not starting from a blank page at
              all, so the thinking happens while the story is still worth reacting to.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-bold text-white mb-3">
              <span className="inline-flex items-center gap-2">
                <Radio className="w-5 h-5 text-red-400" />
                What NewsJack actually does
              </span>
            </h2>
            <p className="text-slate-300 leading-relaxed mb-4">
              It reads the trade press overnight, scores each story for whether it is worth your
              take, and leaves a draft in your voice before 07:30. So the choice in the morning is
              whether to post, not whether you have time to write.
            </p>
            <p className="text-slate-300 leading-relaxed mb-4">
              The feeds are real ones, not a search box. Tech covers TechCrunch, The Verge, Ars
              Technica and Hacker News. Marketing covers Marketing Week, Search Engine Journal and
              Content Marketing Institute. Music and creators covers MBW, Hypebot and Bandcamp. You
              can add your own RSS on top.
            </p>
            <p className="text-slate-300 leading-relaxed">
              You still decide the tone and whether it goes out at all. The free plan gives you one
              jack a day on one industry, with no card and no end date, so you can see what a
              drafted post looks like before deciding anything.
            </p>
          </section>

          <RoastCta
            href={href}
            heading="Check the last post you sent out"
            body="If it landed after the story had cooled, the roast will tell you where the timing shows. Read the verdict, then decide what to change next time."
          />

          <section>
            <h2 className="text-2xl font-bold text-white mb-3">
              One industry is not where your audience actually lives
            </h2>
            <p className="text-slate-300 leading-relaxed mb-4">
              The free plan watches one industry, which is enough if you only ever post about one
              thing. Most people do not. A consultant sells into two sectors. A founder is a tech
              story on Monday and a marketing story on Thursday. The post that lands best is usually
              the one connecting a story in one field to readers in another.
            </p>
            <p className="text-slate-300 leading-relaxed">
              That is the actual limit worth paying to remove. Creator, at £9 a month, watches three
              industries instead of one and raises the daily jack count from one to twenty, so the
              stories that matter to you stop depending on which single beat you had to pick.
            </p>
          </section>
        </article>

        <RoastCta
          href={href}
          heading="Roast your last post before you write the next one"
          body="Free, no account, no card. Paste the post, get the verdict, see what a same-morning draft would have looked like instead."
        />
      </main>

      <Footer />
    </div>
  )
}
