'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { FAQAccordion, MarketingNav } from '@totalaudiopromo/ui'
import { Footer } from '@/components/Footer'
import { AmbientGlow } from '@/components/AmbientGlow'
import { track } from '@/lib/analytics'
import { BRIEFING_SEND_UTC, FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { FAQS, PRICING_TIERS } from '@/lib/landing-copy'
import { LeadStory } from '@/components/site/LeadStory'
import { ProofStrip } from '@/components/site/ProofStrip'
import { AnswerEngineBand, type BandFacts } from '@/components/site/AnswerEngineBand'
import { BillingToggle } from '@/components/site/BillingToggle'
import { SourceLink } from '@/components/site/SourceLink'
import { planCtaHref } from '@/lib/plan-intent'
import { displayPrice, type BillingCycle } from '@/lib/billing/plans'
import type { PublicStats } from '@/lib/public-stats'
import type { Briefing } from '@/lib/briefings-data'
import { SLOP_EXAMPLE_CLEAN, SLOP_EXAMPLE_FLAGGED, SLOP_EXAMPLE_TELLS } from '@/lib/landing-samples'
import {
  Zap,
  Target,
  Share2,
  Mail,
  Flame,
  Check,
  ArrowRight,
  Music,
  Laptop,
  TrendingUp,
  Twitter,
  Linkedin,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'

// Mockup components for How It Works section
function StepMockup({ type }: { type: string }) {
  if (type === 'industries') {
    return (
      <div className="glass-card p-4">
        <div className="text-xs text-slate-400 mb-3">Select your industries</div>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-3 flex flex-col items-center gap-2">
            <Music className="w-5 h-5 text-red-400" />
            <span className="text-xs text-white">Music</span>
            <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center">
              <Check className="w-3 h-3 text-white" />
            </div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3 flex flex-col items-center gap-2 opacity-60">
            <Laptop className="w-5 h-5 text-blue-400" />
            <span className="text-xs text-slate-300">Tech</span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3 flex flex-col items-center gap-2 opacity-60">
            <TrendingUp className="w-5 h-5 text-green-400" />
            <span className="text-xs text-slate-300">Marketing</span>
          </div>
        </div>
      </div>
    )
  }

  if (type === 'stories') {
    return (
      <div className="glass-card p-4 space-y-3">
        <div className="text-xs text-slate-400 mb-2">Trending in Music</div>
        {[
          {
            title: 'Spotify opens AI playlist tools to indie labels',
            relevance: 85,
            urgency: 'high',
          },
          {
            title: 'Vinyl outsells CDs for the first time since 1987',
            relevance: 72,
            urgency: 'medium',
          },
        ].map((story, i) => (
          <div key={i} className="bg-white/5 rounded-lg p-3 border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  story.relevance >= 80
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-yellow-500/20 text-yellow-400'
                }`}
              >
                {story.relevance}%
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  story.urgency === 'high'
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-slate-500/20 text-slate-400'
                }`}
              >
                {story.urgency}
              </span>
            </div>
            <div className="text-sm text-white font-medium">{story.title}</div>
          </div>
        ))}
      </div>
    )
  }

  if (type === 'generate') {
    return (
      <div className="glass-card p-4">
        <div className="text-xs text-slate-400 mb-3">Select platform</div>
        <div className="flex gap-2 mb-4">
          <div className="flex-1 bg-red-500/20 border border-red-500/40 rounded-lg p-2 flex items-center justify-center gap-2">
            <Twitter className="w-4 h-4 text-red-400" />
            <span className="text-xs text-white">Twitter</span>
          </div>
          <div className="flex-1 bg-white/5 border border-white/10 rounded-lg p-2 flex items-center justify-center gap-2 opacity-60">
            <Linkedin className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-slate-300">LinkedIn</span>
          </div>
        </div>
        <button className="w-full btn-gradient py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4" />
          Create a Jack
        </button>
      </div>
    )
  }

  return null
}

const features = [
  {
    icon: Zap,
    title: 'Monitoring that runs without you',
    description: `${FEED_COUNT} RSS feeds, trade titles and community sources, checked every ${SCAN_INTERVAL_MINUTES} minutes. Your laptop can be shut.`,
  },
  {
    icon: Target,
    title: 'A score and a clock on every story',
    description:
      'Scored against your industries and keywords, then marked for urgency, so a busy morning shows you three things worth reading instead of ninety.',
  },
  {
    icon: ShieldCheck,
    title: 'Anti-slop scoring on every draft',
    description:
      'Our own scorer reads each draft for the constructions that give AI writing away. Anything that trips a rule goes back for a rewrite before it reaches you.',
  },
  {
    icon: Share2,
    title: 'Drafts that publish from here',
    description:
      'Written in your voice once you have set one up. Connect LinkedIn and a draft goes live when you press Publish, so the whole thing finishes in one place. Twitter/X and newsletter drafts are yours to copy.',
  },
  {
    icon: Mail,
    title: `Morning angles at ${BRIEFING_SEND_UTC} UTC`,
    description:
      "The day's stories with the angle already worked out, in your inbox before the first meeting.",
  },
  {
    icon: Flame,
    title: 'Post roast',
    description:
      'Paste a draft you wrote yourself and get a blunt edit, scored against the stories peaking today.',
  },
]

const steps = [
  {
    number: '01',
    title: 'Pick what you want watched',
    description:
      'Music, Tech, Marketing, or your own keywords. That decides which sources we read for you.',
    mockup: 'industries',
  },
  {
    number: '02',
    title: 'We read the feeds overnight',
    description:
      'Every story gets a relevance score and an urgency read, so the morning list is short and already sorted.',
    mockup: 'stories',
  },
  {
    number: '03',
    title: 'Approve it and it posts',
    description:
      'Every draft is scored for slop before you see it. Edit a line if you want to, then press Publish and it goes straight to your LinkedIn.',
    mockup: 'generate',
  },
]

// FAQPage structured data for answer engines, derived from the FAQs in lib/landing-copy.
const faqStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((f) => ({
    '@type': 'Question',
    name: f.question,
    acceptedAnswer: { '@type': 'Answer', text: f.answer },
  })),
}

function HomeTierCard({
  tier,
  cycle,
}: {
  tier: (typeof PRICING_TIERS)[number]
  cycle: BillingCycle
}) {
  const price = displayPrice(tier.name, tier.price, cycle)
  return (
    <div
      className={`glass-card p-6 relative flex flex-col ${
        tier.popular ? 'border-red-500/50 shadow-glow' : ''
      }`}
    >
      {tier.popular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-red-500 text-white text-xs font-semibold px-3 py-1 rounded-full whitespace-nowrap">
          Our pick for PR work
        </div>
      )}
      <div className="mb-6">
        <h3 className="text-xl font-bold text-white font-heading">{tier.name}</h3>
        <div className="mt-2 font-mono">
          <span className="text-4xl font-bold text-white">{price.amount}</span>
          {price.unit && <span className="text-slate-500 font-sans text-sm">{price.unit}</span>}
        </div>
        {price.note && <p className="text-emerald-400 text-xs font-semibold mt-1">{price.note}</p>}
        <p className="text-slate-400 mt-2 text-sm">{tier.description}</p>
      </div>
      <ul className="space-y-3 mb-6 flex-1">
        {tier.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm">
            <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <span className="text-slate-300">{feature}</span>
          </li>
        ))}
      </ul>
      <SourceLink
        href={planCtaHref(tier.name, cycle)}
        event="pricing_plan_selected"
        eventProps={{ plan: tier.name.toLowerCase(), billing: cycle, surface: 'home' }}
        className={`w-full block text-center py-3 px-4 rounded-xl font-medium transition-all ${
          tier.popular
            ? 'btn-gradient'
            : 'bg-white/5 border border-white/10 text-white hover:bg-white/10'
        }`}
      >
        {tier.cta}
      </SourceLink>
      {tier.name === 'Agency' && (
        <Link
          href="/contact"
          className="mt-3 text-center text-sm text-slate-400 hover:text-white transition-colors"
        >
          Or talk to us first
        </Link>
      )}
    </div>
  )
}

export interface HomeProps {
  stats: PublicStats | null
  latestBriefing: Briefing | null
  annualAvailable: boolean
  facts: BandFacts
}

export default function HomeClient({ stats, latestBriefing, annualAvailable, facts }: HomeProps) {
  const router = useRouter()
  const [heroPost, setHeroPost] = useState('')
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  return (
    <div className="relative min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
      />
      <AmbientGlow />

      {/* Navigation */}
      <MarketingNav
        logo={
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/30 flex items-center justify-center">
              <Zap className="w-5 h-5 text-red-500 fill-current" />
            </div>
            <span className="font-extrabold text-xl text-white font-heading tracking-tight">
              NewsJack
            </span>
          </Link>
        }
        links={[
          { label: 'Features', href: '#features' },
          { label: 'How it works', href: '#how-it-works' },
          { label: 'Anti-slop', href: '#anti-slop' },
          { label: 'Pricing', href: '#pricing' },
          { label: 'Roast a post', href: '/roast' },
          { label: 'FAQ', href: '#faq' },
        ]}
        cta={
          <div className="flex items-center gap-4">
            <Link
              href="/signin"
              className="text-slate-300 hover:text-white transition-colors text-sm font-medium"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="bg-red-500 hover:bg-red-600 text-white font-bold px-5 py-2 rounded-full text-sm shadow-glow transition-all"
            >
              Start free
            </Link>
          </div>
        }
      />

      <AnswerEngineBand facts={facts} />

      {/* Hero */}
      <section className="relative pt-16 pb-24 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 lg:gap-14 items-center relative z-10">
          {/* Left Column */}
          <div className="lg:col-span-7 text-left">
            <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-mono tracking-wider uppercase font-semibold mb-6">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              Newsjacking for music, tech and marketing
            </div>
            <h1 className="text-[2rem] leading-[1.08] sm:text-5xl lg:text-6xl font-extrabold mb-5 tracking-tight font-heading">
              <span className="text-white">Post about the news</span> <br />
              <span className="gradient-text">while it&apos;s still news</span>
            </h1>
            <p className="text-lg text-slate-400 mb-8 max-w-lg leading-relaxed">
              We read the trade press overnight and leave a scored list and a draft in your voice
              before your first meeting.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 mb-3">
              <Link
                href="/signup"
                onClick={() => track('homepage_cta_clicked', { cta: 'hero_monitoring' })}
                className="inline-flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white font-bold text-sm px-7 py-3.5 rounded-full shadow-glow transition-all"
              >
                <Zap className="w-4 h-4 fill-current" />
                Start free monitoring
              </Link>
              <Link
                href="/roast"
                onClick={() => track('homepage_cta_clicked', { cta: 'hero_roast' })}
                className="inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-sm px-6 py-3.5 rounded-full transition-all"
              >
                Roast one post
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <p className="text-slate-500 text-xs font-medium">
              Free plan, no card, one jack a day.
            </p>
          </div>

          {/* Right Column: the lead story from the latest published briefing */}
          <div id="hero-briefing" className="lg:col-span-5">
            {latestBriefing && <LeadStory briefing={latestBriefing} />}
          </div>
        </div>

        {/* Checkable figures from the running product, in place of a mocked-up dashboard */}
        <div className="mt-16 max-w-5xl mx-auto relative z-10">
          <ProofStrip stats={stats} />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 font-heading tracking-tight text-white">
              What you get
            </h2>
            <p className="text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
              The scanning, the scoring and the first draft, done before you open your laptop.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="glass-card p-7 rounded-2xl border border-white/10 hover:border-white/20 transition-colors duration-200"
              >
                <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-5">
                  <feature.icon className="w-5 h-5 text-red-400" />
                </div>

                <h3 className="text-lg font-bold text-white mb-2 font-heading">{feature.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-5xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-white font-heading tracking-tight mb-4">
              How it works
            </h2>
            <p className="text-lg text-slate-400">
              Setting it up takes about five minutes. After that it runs on its own.
            </p>
          </div>
          <div className="space-y-16">
            {steps.map((step, index) => (
              <div
                key={step.number}
                className={`flex flex-col md:flex-row items-center gap-8 ${
                  index % 2 === 1 ? 'md:flex-row-reverse' : ''
                }`}
              >
                <div className="flex-1">
                  <div className="text-xs font-mono font-semibold tracking-widest text-red-400 mb-3">
                    {step.number}
                  </div>
                  <h3 className="text-2xl font-bold text-white font-heading mb-2">{step.title}</h3>
                  <p className="text-base text-slate-400 leading-relaxed">{step.description}</p>
                </div>
                <div className="flex-1">
                  <StepMockup type={step.mockup} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Anti-slop — the check that runs on every draft, shown rather than claimed */}
      <section id="anti-slop" className="py-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-5xl mx-auto relative z-10">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-full text-[11px] font-mono tracking-wider uppercase font-semibold mb-5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Runs on every generation
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-white font-heading tracking-tight mb-4">
              Drafts get marked before you see them
            </h2>
            <p className="text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
              The prompt bans the constructions that give AI writing away, and a scorer checks
              whether the model listened. Anything scoring three or more goes back for one rewrite,
              and you get whichever version comes back cleaner.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {/* Rejected */}
            <div className="glass-card p-6 rounded-2xl border border-red-500/20">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-red-400">
                  Sent back
                </span>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-red-500/10 text-red-400 px-2.5 py-1 rounded-full border border-red-500/30">
                  Slop score {SLOP_EXAMPLE_FLAGGED.score}
                </span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                &ldquo;{SLOP_EXAMPLE_FLAGGED.text}&rdquo;
              </p>
              <div className="pt-4 border-t border-white/10 space-y-2">
                {SLOP_EXAMPLE_TELLS.map((tell) => (
                  <div key={tell.rule} className="flex items-baseline gap-2 text-xs">
                    <span className="font-mono text-red-400 shrink-0 w-7">{tell.weight}</span>
                    {/* min-w-0 so the rule name and evidence wrap on a phone
                        instead of forcing the card past the viewport. */}
                    <div className="min-w-0">
                      <span className="font-mono text-slate-300">{tell.rule}</span>{' '}
                      <span className="text-slate-500 break-words">{tell.note}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Passed */}
            <div className="glass-card p-6 rounded-2xl border border-emerald-500/20">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  What you get
                </span>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/30">
                  Slop score {SLOP_EXAMPLE_CLEAN.score}
                </span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                &ldquo;{SLOP_EXAMPLE_CLEAN.text}&rdquo;
              </p>
              <div className="pt-4 border-t border-white/10 text-xs text-slate-400 leading-relaxed">
                Same story, same length. It names a thing that happened and takes a position you
                could argue with, which is the part a reader notices.
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500 mt-6 max-w-2xl mx-auto leading-relaxed">
            That first draft came off this page. It was our own sample post for months, until we ran
            the scorer over it and it came back a 6.
          </p>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-bold font-heading text-white mb-4">Pricing</h2>
            <p className="text-lg text-slate-400">
              The free plan is the trial. It has no end date.
            </p>
            {annualAvailable && (
              <div className="mt-6 flex justify-center">
                <BillingToggle cycle={cycle} onChange={setCycle} />
              </div>
            )}
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {PRICING_TIERS.map((tier) => (
              <HomeTierCard key={tier.name} tier={tier} cycle={cycle} />
            ))}
          </div>
          <p className="text-center text-slate-500 mt-8 text-sm">
            The free plan needs no card and never expires. Paid plans bill through Stripe and you
            can cancel from your billing page at any time.
          </p>
        </div>
      </section>

      {/* Sample Roast Section — demoted below pricing as a low-friction tool */}
      <section id="sample-roast" className="py-16 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-2xl mx-auto relative z-10">
          <div>
            <div className="glass-card p-6 sm:p-8 border border-white/10 rounded-3xl shadow-2xl">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-orange-500/20 border border-orange-500/30 flex items-center justify-center">
                    <Flame className="w-4 h-4 text-orange-400" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-white block">
                      Roast a draft of your own
                    </span>
                    <span className="text-[11px] text-slate-400">
                      A blunt edit, scored against today&apos;s stories. Free, no sign-up
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-orange-500/20 text-orange-400 px-2.5 py-1 rounded-full border border-orange-500/30">
                  Try it
                </span>
              </div>

              <div className="space-y-3">
                <label
                  htmlFor="sample-hero-post"
                  className="block text-xs font-mono font-semibold uppercase tracking-wider text-slate-400"
                >
                  Paste your draft post
                </label>
                <textarea
                  id="sample-hero-post"
                  rows={3}
                  value={heroPost}
                  onChange={(e) => setHeroPost(e.target.value)}
                  placeholder="Paste your draft tweet or LinkedIn post..."
                  className="w-full bg-slate-950/90 border border-white/10 rounded-xl p-3 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-red-500 resize-none"
                />
                <button
                  onClick={() => {
                    if (heroPost.trim()) {
                      router.push(`/roast?post=${encodeURIComponent(heroPost.trim())}&auto=true`)
                    }
                  }}
                  disabled={!heroPost.trim()}
                  className="w-full btn-gradient py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Flame className="w-4 h-4 text-orange-400" />
                  Roast my post, free
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Founder note — an honest word from the team that builds and uses NewsJack */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-2xl mx-auto relative z-10">
          <div>
            <div className="glass-card p-8 sm:p-10 text-center">
              <h2 className="text-2xl sm:text-3xl font-bold gradient-text-white mb-6">
                Built by people who pitch music for a living
              </h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                NewsJack came out of Total Audio Promo, our music PR company. Every morning we were
                scanning the trade press for stories our artists could react to, then racing to
                draft posts before the moment passed. So we built the tool we wanted: it watches the
                music news for you, scores what&rsquo;s worth jumping on, and drafts the post in
                your voice. We use it every day for our own clients.
              </p>
              <p className="text-sm font-medium text-white mt-6">Chris, Total Audio Promo</p>
              <div className="mt-8 pt-6 border-t border-white/10 text-left">
                <p className="text-xs font-mono tracking-wider uppercase text-red-400 mb-3">
                  The draft that beat everything hand-written
                </p>
                <p className="text-slate-300 leading-relaxed text-sm">
                  20 August: NewsJack flagged the morning&rsquo;s radio trade story and drafted the
                  take. Chris rewrote the opening line and posted it.{' '}
                  <span className="text-white font-semibold">Four times the reach</span> of anything
                  he wrote by hand that fortnight: 336 impressions against a 12 to 83 range.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-3xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold gradient-text-white mb-4">
              Frequently asked questions
            </h2>
          </div>
          <div>
            <FAQAccordion items={FAQS} />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-red-500/10 via-rose-500/10 to-pink-500/10" />
        <div className="absolute inset-0 bg-dot-pattern opacity-30" />
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-3xl sm:text-4xl font-bold font-heading tracking-tight text-white mb-5">
            One free jack a day, for as long as you want it
          </h2>
          <p className="text-lg text-slate-400 mb-8">
            Pick your industries, and tomorrow morning there is a scored list and a draft waiting.
            No card, no end date.
          </p>
          <Link
            href="/signup"
            onClick={() => track('homepage_cta_clicked', { cta: 'footer_signup' })}
            className="btn-gradient btn-shimmer inline-flex items-center gap-2"
          >
            Start free
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>

      {/* PR Agency Cross-sell */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 border-t border-white/5">
        <div className="max-w-4xl mx-auto">
          <div className="glass-card p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-white mb-1">From the same team</p>
              <p className="text-sm text-slate-400">
                Releasing your own music? Total Audio Promo prepares a release pack for each single,
                EP or album and drafts the pitches for you to approve.
              </p>
            </div>
            <a
              href="https://totalaudiopromo.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 bg-white/5 border border-white/10 hover:bg-white/10 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors flex items-center gap-2"
            >
              See Total Audio Promo
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <Footer />
    </div>
  )
}
