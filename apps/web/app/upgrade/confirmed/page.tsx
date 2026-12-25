import type { Metadata } from 'next'
import Link from 'next/link'
import type Stripe from 'stripe'
import { CheckCircle2, Clock } from 'lucide-react'
import { stripe } from '@/lib/stripe'
import {
  confirmCheckout,
  loadCheckoutSession,
  type CheckoutConfirmation,
} from '@/lib/billing/checkout-confirmation'
import { fulfilCheckoutFromPage, getSupabaseAdmin } from '@/lib/billing/checkout-fulfilment'
import { LogoMark } from '@/components/LogoMark'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Payment confirmation',
  robots: { index: false, follow: false },
}

type Confirmed = Extract<CheckoutConfirmation, { kind: 'confirmed' }>

function retrieveWithLineItems(id: string) {
  return stripe.checkout.sessions.retrieve(id, { expand: ['line_items'] })
}

/**
 * Stripe has already confirmed the payment by the time this runs, so a failed
 * fallback write must not turn the page into an error. The webhook still
 * applies the upgrade.
 */
async function liveSubscriptionStatus(
  session: Stripe.Checkout.Session
): Promise<Stripe.Subscription.Status | null> {
  if (typeof session.subscription !== 'string') return null
  return (await stripe.subscriptions.retrieve(session.subscription)).status
}

async function fulfilQuietly(session: Stripe.Checkout.Session): Promise<void> {
  try {
    const status = await liveSubscriptionStatus(session)
    await fulfilCheckoutFromPage(getSupabaseAdmin(), session, new Date(), status)
  } catch (error) {
    console.error('[upgrade-confirmed] fallback fulfilment failed', error)
  }
}

function ConfirmedView({ confirmation }: { confirmation: Confirmed }) {
  const { tierName, priceLabel, email } = confirmation
  return (
    <>
      <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-400" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-slate-100">Payment received</h1>
      <p className="mt-2 text-lg text-slate-200">You&apos;re on NewsJack {tierName}</p>
      <p className="mt-1 text-slate-400">{priceLabel}</p>
      {email && (
        <p className="mt-6 text-sm text-slate-300">
          Stripe has emailed your receipt to{' '}
          <span className="break-words font-medium text-slate-100">{email}</span>
        </p>
      )}
      <div className="mt-8 space-y-3">
        <Link
          href="/dashboard"
          className="btn-gradient flex w-full items-center justify-center rounded-lg py-3 font-semibold"
        >
          Open your dashboard
        </Link>
        <Link
          href="/dashboard/billing"
          className="flex w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 py-3 font-medium text-slate-100 transition-colors hover:bg-white/10"
        >
          Manage or cancel any time
        </Link>
      </div>
      {email && (
        <p className="mt-6 text-sm text-slate-400">
          On another device? Sign in with{' '}
          <span className="break-words text-slate-200">{email}</span> to use your plan there.
        </p>
      )}
    </>
  )
}

function UnconfirmedView() {
  return (
    <>
      <Clock className="mx-auto mb-4 h-12 w-12 text-slate-400" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-slate-100">
        We couldn&apos;t confirm your payment yet
      </h1>
      <p className="mt-4 text-slate-300">
        If you were charged it will show on your account within a few minutes. Contact{' '}
        <a
          href="mailto:info@totalaudiopromo.com"
          className="break-words font-medium text-brand-400 hover:text-brand-300"
        >
          info@totalaudiopromo.com
        </a>{' '}
        if not.
      </p>
      <Link
        href="/dashboard"
        className="mt-8 flex w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 py-3 font-medium text-slate-100 transition-colors hover:bg-white/10"
      >
        Go to your dashboard
      </Link>
    </>
  )
}

export default async function UpgradeConfirmedPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string | string[] }>
}) {
  const { session_id: sessionId } = await searchParams
  const session = await loadCheckoutSession(
    typeof sessionId === 'string' ? sessionId : undefined,
    retrieveWithLineItems
  )
  const confirmation = confirmCheckout(session)
  if (session && confirmation.kind === 'confirmed') await fulfilQuietly(session)

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="glass-card rounded-2xl p-6 text-center sm:p-8">
          <Link href="/" className="mb-6 inline-flex items-center gap-2">
            <LogoMark className="w-8 h-8" />
            <span className="text-xl font-bold text-slate-100">NewsJack</span>
          </Link>
          {confirmation.kind === 'confirmed' ? (
            <ConfirmedView confirmation={confirmation} />
          ) : (
            <UnconfirmedView />
          )}
        </div>
      </div>
    </main>
  )
}
