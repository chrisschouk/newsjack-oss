'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Check, Loader2, Crown, Zap, Building2 } from 'lucide-react'
import { InlineAlert } from '@/components/InlineAlert'
import { PageHeader } from '@totalaudiopromo/ui/app'
import { track } from '@/lib/analytics'
import { readPlanChoice, type SelfServePlan } from '@/lib/plan-intent'
import { chargeLine, displayPrice, type BillingCycle } from '@/lib/billing/plans'
import { BillingToggle } from '@/components/site/BillingToggle'

export const dynamic = 'force-dynamic'

const tiers = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    icon: Zap,
    description: 'Get started with basic newsjacking',
    features: [
      '1 Jack per day',
      '1 industry monitored',
      'House voice',
      'Web dashboard & Chrome extension',
    ],
  },
  {
    id: 'creator',
    name: 'Creator',
    price: 9,
    icon: Crown,
    description: 'For artists and creators posting daily',
    features: [
      '20 Jacks per day',
      '3 industries monitored',
      'Custom brand voice profile',
      'Curated morning angles email',
      'All platforms (Twitter, LinkedIn, newsletter)',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 29,
    icon: Building2,
    description: 'For PR pros and content teams',
    features: [
      'Unlimited Jacks and roasts',
      '10 industries monitored',
      'Your own voice profile',
      'Morning angles email',
      'API access',
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    price: 79,
    icon: Building2,
    description: 'For agencies managing multiple brands',
    features: [
      'Everything in Pro',
      'Unlimited industries',
      'Direct email support from the people who build it',
    ],
  },
]

type Tier = (typeof tiers)[number]
const TIER_RANK: Record<string, number> = { free: 0, creator: 1, pro: 2, agency: 3 }

function PlanCard({
  tier,
  currentTier,
  cycle,
  upgrading,
  onUpgrade,
}: {
  tier: Tier
  currentTier: string
  cycle: BillingCycle
  upgrading: string | null
  onUpgrade: (tier: string) => Promise<void>
}) {
  const current = tier.id === currentTier
  const downgrade = (TIER_RANK[tier.id] ?? 0) < (TIER_RANK[currentTier] ?? 0)
  const border = current ? 'border-brand-500/50 bg-brand-500/5' : 'border-white/10'

  return (
    <div className={`relative bg-white/5 backdrop-blur-sm rounded-2xl border-2 p-6 ${border}`}>
      <PlanBadge current={current} />
      <div className="flex items-center gap-3 mb-4">
        <tier.icon className={`w-6 h-6 ${current ? 'text-brand-400' : 'text-slate-300'}`} />
        <h3 className="text-xl font-bold text-slate-100">{tier.name}</h3>
      </div>
      <PlanPrice name={tier.name} price={tier.price} cycle={cycle} />
      <p className="text-slate-400 text-sm mb-6">{tier.description}</p>
      <ul className="space-y-3 mb-6">
        {tier.features.map((feature) => (
          <li key={feature} className="flex items-center gap-2 text-sm">
            <Check className="w-4 h-4 text-brand-400 flex-shrink-0" />
            <span className="text-slate-300">{feature}</span>
          </li>
        ))}
      </ul>
      <PlanAction
        tier={tier}
        current={current}
        downgrade={downgrade}
        upgrading={upgrading}
        onUpgrade={onUpgrade}
      />
    </div>
  )
}

function PlanBadge({ current }: { current: boolean }) {
  if (current) {
    return (
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-500 text-white text-xs font-medium px-3 py-1 rounded-full">
        Current plan
      </div>
    )
  }
  return null
}

function PlanPrice({ name, price, cycle }: { name: string; price: number; cycle: BillingCycle }) {
  const shown = displayPrice(name, String(price), cycle)
  return (
    <div className="mb-4">
      <span className="text-3xl font-bold text-slate-100">{shown.amount}</span>
      {shown.unit && <span className="text-slate-400">{shown.unit}</span>}
      {shown.note && <p className="text-xs font-semibold text-emerald-400">{shown.note}</p>}
    </div>
  )
}

function PlanAction({
  tier,
  current,
  downgrade,
  upgrading,
  onUpgrade,
}: {
  tier: Tier
  current: boolean
  downgrade: boolean
  upgrading: string | null
  onUpgrade: (tier: string) => Promise<void>
}) {
  const busy = upgrading === tier.id
  const colour = current
    ? 'bg-white/10 text-slate-400 cursor-not-allowed'
    : downgrade
      ? 'bg-white/5 text-slate-500 cursor-not-allowed'
      : 'bg-white/10 text-slate-100 hover:bg-white/20'
  const label = current ? 'Current plan' : downgrade ? 'Contact support' : `Upgrade to ${tier.name}`
  return (
    <button
      onClick={() => onUpgrade(tier.id)}
      disabled={current || downgrade || upgrading !== null}
      className={`w-full py-3 px-4 rounded-lg font-medium transition-colors ${colour} disabled:opacity-50`}
    >
      {busy ? (
        <span className="flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Processing...
        </span>
      ) : (
        label
      )}
    </button>
  )
}

/**
 * The plan picked on the pricing page, carried through sign-up as `?plan=`.
 * One button straight to its Stripe checkout, so the choice the visitor made
 * there is the first thing they see here.
 */
function ChosenPlan({
  plan,
  cycle,
  currentTier,
  upgrading,
  onUpgrade,
}: {
  plan: SelfServePlan | null
  cycle: BillingCycle
  currentTier: string
  upgrading: string | null
  onUpgrade: (tier: string) => Promise<void>
}) {
  const tier = tiers.find((t) => t.id === plan)
  if (!tier || (TIER_RANK[currentTier] ?? 0) >= (TIER_RANK[tier.id] ?? 0)) return null
  return (
    <div className="mb-8 rounded-2xl border-2 border-brand-500 bg-brand-500/5 p-6">
      <p className="text-sm text-brand-300">You chose {tier.name} on the pricing page</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">
        {chargeLine(tier.id as SelfServePlan, cycle)}. Payment is taken on Stripe&apos;s secure
        page.
      </p>
      <button
        onClick={() => onUpgrade(tier.id)}
        disabled={upgrading !== null}
        className="btn-gradient mt-4 inline-flex items-center gap-2 rounded-lg px-5 py-3 font-medium disabled:opacity-50"
      >
        {upgrading === tier.id && <Loader2 className="h-4 w-4 animate-spin" />}
        Continue to payment
      </button>
    </div>
  )
}

function CurrentPlan({ tier }: { tier: string }) {
  const icons: Record<string, typeof Zap> = {
    free: Zap,
    creator: Crown,
    pro: Building2,
    agency: Building2,
  }
  const Icon = icons[tier] || Zap
  return (
    <div className="bg-brand-500/10 border border-brand-500/20 rounded-2xl p-6 mb-8">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center">
          <Icon className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <p className="text-sm text-brand-300">Current plan</p>
          <p className="text-lg font-semibold text-brand-200 capitalize">{tier}</p>
        </div>
      </div>
    </div>
  )
}

export default function BillingPage() {
  const [currentTier, setCurrentTier] = useState<string>('free')
  const [loading, setLoading] = useState(true)
  const [upgrading, setUpgrading] = useState<string | null>(null)
  // Checkout and the portal both used to fail into a native alert(), which
  // blocks the page and is gone the moment it is dismissed, so the reason a
  // payment failed could not be re-read or copied.
  const [actionError, setActionError] = useState<string | null>(null)
  const [chosenPlan, setChosenPlan] = useState<SelfServePlan | null>(null)
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [annualAvailable, setAnnualAvailable] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    const choice = readPlanChoice(window.location.search)
    setChosenPlan(choice.plan)
    fetch('/api/stripe/checkout')
      .then((res) => (res.ok ? res.json() : { annual: false }))
      .then((body: { annual: boolean }) => {
        setAnnualAvailable(body.annual)
        if (body.annual) setCycle(choice.cycle)
      })
      .catch(() => setAnnualAvailable(false))
  }, [])

  useEffect(() => {
    async function loadSubscription() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        const { data } = await supabase
          .from('subscriptions')
          .select('tier')
          .eq('user_id', user.id)
          .single()

        if (data) {
          setCurrentTier(data.tier)
        }
      }
      setLoading(false)
    }
    loadSubscription()
  }, [supabase])

  const handleUpgrade = async (tier: string) => {
    if (tier === 'free' || tier === currentTier) return

    setUpgrading(tier)
    setActionError(null)
    // Agency has no annual price, so it always checks out monthly.
    const billing: BillingCycle = annualAvailable && tier !== 'agency' ? cycle : 'monthly'
    track('checkout_started', {
      tier,
      billing,
      from_tier: currentTier,
      from_pricing: tier === chosenPlan,
    })
    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, billing }),
      })

      const { url, error } = await response.json()

      if (error) {
        setActionError(error)
        return
      }

      if (url) {
        window.location.href = url
      }
    } catch (err) {
      console.error('Upgrade error:', err)
      setActionError(
        'Could not reach Stripe to start the upgrade. Nothing has been charged. Try again.'
      )
    } finally {
      setUpgrading(null)
    }
  }

  const handlePortal = async () => {
    setActionError(null)
    try {
      const response = await fetch('/api/stripe/portal', { method: 'POST' })
      const { url, error } = await response.json()
      if (error) return setActionError(error)
      if (url) window.location.href = url
    } catch {
      setActionError('Could not open the Stripe portal. Your subscription is unchanged.')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Billing & Plans"
        description="Manage your subscription and billing details."
      />
      <ChosenPlan
        plan={chosenPlan}
        cycle={annualAvailable ? cycle : 'monthly'}
        currentTier={currentTier}
        upgrading={upgrading}
        onUpgrade={handleUpgrade}
      />
      <CurrentPlan tier={currentTier} />

      {actionError && <InlineAlert className="mb-6">{actionError}</InlineAlert>}

      {annualAvailable && (
        <div className="mb-6">
          <BillingToggle cycle={cycle} onChange={setCycle} />
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {tiers.map((tier) => (
          <PlanCard
            key={tier.id}
            tier={tier}
            currentTier={currentTier}
            cycle={annualAvailable ? cycle : 'monthly'}
            upgrading={upgrading}
            onUpgrade={handleUpgrade}
          />
        ))}
      </div>

      {currentTier !== 'free' && (
        <div className="mt-8 glass-card p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-100">Manage Subscription</h3>
              <p className="text-sm text-slate-400 mt-1">
                Update your payment method, download invoices, or cancel. Changes take effect in
                Stripe straight away.
              </p>
            </div>
            <button
              onClick={handlePortal}
              className="shrink-0 bg-white/10 text-slate-100 hover:bg-white/20 px-4 py-2 rounded-lg font-medium transition-colors"
            >
              Manage Subscription
            </button>
          </div>
        </div>
      )}

      {/* This used to read "Need to cancel? Contact support", twenty lines under
          a button that opens the Stripe portal and cancels. It also showed on
          the free plan, to people with nothing to cancel. */}
      <div className="mt-8 text-center text-sm text-slate-400">
        <p>
          Paid plans bill from the day you start,{' '}
          {annualAvailable ? 'monthly or yearly' : 'monthly'}. The free plan stays free.
        </p>
        <p className="mt-1">
          {currentTier === 'free' ? (
            <>
              Questions before you upgrade?{' '}
              <a
                href="mailto:info@totalaudiopromo.com"
                className="text-brand-400 hover:text-brand-300"
              >
                Ask us
              </a>
            </>
          ) : (
            <>
              Cancel any time from Manage Subscription above, or{' '}
              <a
                href="mailto:info@totalaudiopromo.com"
                className="text-brand-400 hover:text-brand-300"
              >
                ask us
              </a>{' '}
              if something is wrong.
            </>
          )}
        </p>
      </div>
    </div>
  )
}
