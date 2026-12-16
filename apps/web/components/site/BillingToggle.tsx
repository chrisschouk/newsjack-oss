'use client'

import type { BillingCycle } from '@/lib/billing/plans'

/** Monthly or annual. Shown only once the annual Stripe prices exist. */
export function BillingToggle({
  cycle,
  onChange,
}: {
  cycle: BillingCycle
  onChange: (cycle: BillingCycle) => void
}) {
  const options: { id: BillingCycle; label: string }[] = [
    { id: 'monthly', label: 'Monthly' },
    { id: 'annual', label: 'Annual, two months free' },
  ]
  return (
    <div
      role="radiogroup"
      aria-label="Billing period"
      className="inline-flex rounded-full bg-white/5 border border-white/10 p-1"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={cycle === option.id}
          onClick={() => onChange(option.id)}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
            cycle === option.id ? 'bg-red-500 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
