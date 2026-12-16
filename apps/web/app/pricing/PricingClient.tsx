'use client'

import { useState } from 'react'
import Link from 'next/link'
import { PRICING_TIERS } from '@/lib/landing-copy'
import { planCtaHref } from '@/lib/plan-intent'
import { displayPrice, type BillingCycle } from '@/lib/billing/plans'
import { SourceLink } from '@/components/site/SourceLink'
import { BillingToggle } from '@/components/site/BillingToggle'
import { AnswerEngineBand, type BandFacts } from '@/components/site/AnswerEngineBand'
import { MarketingNav, FAQAccordion, AnimatedSection } from '@totalaudiopromo/ui'
import { Footer } from '@/components/Footer'
import { AmbientGlow } from '@/components/AmbientGlow'
import { Zap, Check, ArrowRight, ShieldAlert, HelpCircle } from 'lucide-react'

const faqs = [
  {
    question: 'Do I have to pay to try it?',
    answer:
      'No. The free plan gives you one Jack a day on one industry, with no card and no end date. Move up when one a day stops being enough.',
  },
  {
    question: 'What happens when I choose a paid plan?',
    answer:
      'You confirm your email with a six-digit code, then go straight to a Stripe checkout page for the plan you picked. NewsJack never sees your card. The plan starts as soon as Stripe confirms the payment.',
  },
  {
    question: 'Can I change plans or cancel?',
    answer:
      'Yes, from the billing page in your dashboard, which opens the Stripe customer portal. If you cancel, the paid features stay on until the end of the period you have paid for.',
  },
  {
    question: 'What is a Jack?',
    answer:
      'One drafted post, written from a story NewsJack scored for you. Free accounts get one a day, Creator twenty, Pro and Agency as many as you need. Roasts of your own drafts are counted separately.',
  },
  {
    question: 'What are industries and keywords?',
    answer:
      'Industries are the groups of sources NewsJack reads for you: music, tech, marketing, live and touring, sync and licensing, radio and podcast. Keywords on top narrow the list to your artists, labels or topics.',
  },
  {
    question: 'How do you keep the drafts from reading like AI wrote them?',
    answer:
      'The prompt bans the constructions that give AI writing away, and then a scorer we wrote checks whether the model listened: banned words, the "it is not X, it is Y" move, tricolons, engagement-bait closers, sentences that all come out the same length. Anything that trips a rule goes back for one rewrite. It runs on every plan, the free one included.',
  },
  {
    question: 'How is the custom voice set up?',
    answer:
      'On Creator, Pro and Agency you paste a few of your real posts, describe your tone, list the words you never use, and read a sample draft before you save. The free plan uses the house voice.',
  },
]

function TierCard({ tier, cycle }: { tier: (typeof PRICING_TIERS)[number]; cycle: BillingCycle }) {
  const price = displayPrice(tier.name, tier.price, cycle)
  return (
    <div
      className={`glass-card p-6 relative flex flex-col justify-between ${
        tier.popular ? 'border-red-500/50 shadow-glow' : ''
      }`}
    >
      {tier.popular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-red-500 text-white text-xs font-semibold px-3 py-1 rounded-full whitespace-nowrap">
          Our pick for PR work
        </div>
      )}
      <div>
        <div className="mb-6">
          <h3 className="text-xl font-bold text-white">{tier.name}</h3>
          <div className="mt-2">
            <span className="text-4xl font-bold gradient-text">{price.amount}</span>
            {price.unit && <span className="text-slate-500">{price.unit}</span>}
          </div>
          {price.note && (
            <p className="text-emerald-400 text-xs font-semibold mt-1">{price.note}</p>
          )}
          <p className="text-slate-400 mt-2 text-sm">{tier.description}</p>
        </div>
        <ul className="space-y-3 mb-8">
          {tier.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-sm">
              <Check className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <span className="text-slate-300">{feature}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col">
        <SourceLink
          href={planCtaHref(tier.name, cycle)}
          event="pricing_plan_selected"
          eventProps={{ plan: tier.name.toLowerCase(), billing: cycle, surface: 'pricing' }}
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
    </div>
  )
}

export default function PricingClient({
  annualAvailable,
  facts,
}: {
  annualAvailable: boolean
  facts: BandFacts
}) {
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  return (
    <div className="relative min-h-screen bg-slate-950 bg-mesh text-slate-100">
      <AmbientGlow />

      {/* Navigation */}
      <MarketingNav
        logo={
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl text-white">NewsJack</span>
          </Link>
        }
        links={[
          { label: 'Features', href: '/#features' },
          { label: 'How it works', href: '/#how-it-works' },
          { label: 'Anti-slop', href: '/#anti-slop' },
          { label: 'Pricing', href: '#pricing' },
          { label: 'Roast a post', href: '/roast' },
          { label: 'FAQ', href: '#faq' },
        ]}
        cta={
          <div className="flex items-center gap-4">
            <Link href="/signin" className="text-slate-300 hover:text-white transition-colors">
              Sign in
            </Link>
            <Link href="/signup" className="btn-gradient px-4 py-2 text-sm">
              Start free
            </Link>
          </div>
        }
      />

      <AnswerEngineBand page="pricing" facts={facts} />

      {/* Hero Section */}
      <main className="pt-32 pb-20 px-4 sm:px-6 lg:px-8 relative">
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl font-bold gradient-text-white mb-4">
              Pricing that fits your roster size
            </h1>
            <p className="text-xl text-slate-400 max-w-2xl mx-auto">
              Start free. Move to Creator, Pro or Agency when one Jack a day stops being enough.
            </p>
          </div>

          {/* Every figure here is checkable against the running product */}
          <div className="max-w-4xl mx-auto mb-16">
            <div className="glass-card p-6 rounded-2xl">
              <h2 className="text-lg font-semibold text-white mb-4">How NewsJack works</h2>
              <div className="grid sm:grid-cols-3 gap-6 text-left">
                <div>
                  <div className="text-2xl font-bold text-red-400">Every 5 minutes</div>
                  <p className="text-xs text-slate-400 mt-1">
                    The trade press and music news sources are scanned and scored against your
                    focus.
                  </p>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-400">Every morning</div>
                  <p className="text-xs text-slate-400 mt-1">
                    A briefing email lists the stories worth a post, ranked for your focus.
                  </p>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-400">You press post</div>
                  <p className="text-xs text-slate-400 mt-1">
                    Nothing goes out on its own. Every draft waits for you to edit and approve it.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Pricing Grid */}
          <section id="pricing" className="mb-20">
            {annualAvailable && (
              <div className="mb-10 flex justify-center">
                <BillingToggle cycle={cycle} onChange={setCycle} />
              </div>
            )}
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
              {PRICING_TIERS.map((tier) => (
                <TierCard key={tier.name} tier={tier} cycle={cycle} />
              ))}
            </div>
            <p className="text-center text-slate-500 mt-8 text-sm">
              The free plan needs no card and never expires. Paid plans bill through Stripe and you
              can cancel from your billing page at any time.
            </p>
          </section>

          {/* Pricing FAQ Section */}
          <section id="faq" className="max-w-3xl mx-auto mb-20 border-t border-white/5 pt-16">
            <div className="text-center mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4 flex items-center justify-center gap-2">
                <HelpCircle className="w-6 h-6 text-red-400" />
                Questions about plans
              </h2>
              <p className="text-slate-400">Everything you need to know about plans and billing.</p>
            </div>
            <FAQAccordion items={faqs} />
          </section>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  )
}
