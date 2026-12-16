'use client'

/**
 * Step 1. Pick a beat.
 *
 * The limit is stated before the click, not after it. On the free tier that
 * limit is one, and the settings screen used to let you click a second and
 * silently do nothing — the defect #104 fixed there and the reason the number
 * is written under the grid here rather than discovered.
 *
 * The five industries beyond the limit are shown, dimmed, not hidden. Someone
 * who covers sync as well as music should be able to see that NewsJack does
 * sync, and what it costs.
 */

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@totalaudiopromo/ui/app'
import { InlineAlert } from '@/components/InlineAlert'
import { INDUSTRIES } from '@/app/dashboard/settings/industries'
import { isIndustrySlug, type IndustrySlug } from '@/lib/domain/industries'
import type { OnboardingState } from '../WelcomeFlow'
import type { OnboardingStep } from '@/lib/domain/onboarding'

/**
 * What is already saved, or else the industry the visitor chose before signing
 * up (the roast page's "tomorrow's briefing for…" link carries `?industry=`).
 */
function initialIndustries(saved: string[]): IndustrySlug[] {
  if (saved.length > 0) return saved as IndustrySlug[]
  const requested = new URLSearchParams(window.location.search).get('industry')
  return requested && isIndustrySlug(requested) ? [requested] : []
}

export function IndustryStep({
  state,
  go,
  reload,
}: {
  state: OnboardingState
  go: (step: OnboardingStep) => void
  reload: () => Promise<void>
}) {
  const [chosen, setChosen] = useState<IndustrySlug[]>(() => initialIndustries(state.industries))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const limit = state.industriesLimit
  const atLimit = chosen.length >= limit

  function toggle(id: IndustrySlug) {
    setError(null)
    if (chosen.includes(id)) {
      setChosen(chosen.filter((s) => s !== id))
      return
    }
    // At the ceiling a second pick replaces the first rather than doing
    // nothing. On the free tier, where the limit is one, "nothing happens" is
    // the second click on every tile.
    setChosen(limit === 1 ? [id] : atLimit ? chosen : [...chosen, id])
  }

  async function save() {
    setSaving(true)
    setError(null)
    const res = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'industry', industries: chosen }),
    })
    const body = await res.json().catch(() => ({}))
    setSaving(false)

    if (!res.ok) {
      setError(body.error ?? 'Could not save that. Try again.')
      return
    }
    await reload()
    go('focus')
  }

  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-2">
        What do you want to jack?
      </h1>
      <p className="text-slate-300 mb-6">
        Pick the industry you actually talk about. You can change it whenever.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 mb-5">
        {INDUSTRIES.map((industry) => {
          const selected = chosen.includes(industry.id)
          const locked = !selected && atLimit && limit > 1
          const Icon = industry.icon

          return (
            <button
              key={industry.id}
              type="button"
              onClick={() => toggle(industry.id)}
              aria-pressed={selected}
              disabled={locked}
              className={`text-left rounded-xl border p-4 transition-colors ${
                selected
                  ? 'border-brand-500/55 bg-brand-500/10'
                  : 'border-white/10 bg-white/[0.03] hover:border-white/20'
              } ${locked ? 'opacity-45 cursor-not-allowed' : ''}`}
            >
              <span
                className={`mb-3 flex h-8 w-8 items-center justify-center rounded-lg ${industry.color}`}
              >
                <Icon className="h-4 w-4 text-white" />
              </span>
              <span className="block text-sm font-semibold text-slate-100">{industry.name}</span>
              <span className="mt-0.5 block text-xs text-slate-400">{industry.description}</span>
            </button>
          )
        })}
      </div>

      <p className="text-sm text-slate-300 mb-5">
        {limit === 1 ? (
          <>
            <strong className="text-slate-100">Free covers one industry.</strong> Creator is £9 a
            month for three.
          </>
        ) : (
          <>
            Your plan covers <strong className="text-slate-100">{limit}</strong>. You have picked{' '}
            {chosen.length}.
          </>
        )}
      </p>

      {error && <InlineAlert className="mb-4">{error}</InlineAlert>}

      <Button onClick={save} disabled={chosen.length === 0 || saving}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        Continue
      </Button>
    </div>
  )
}
