'use client'

/**
 * Step 2. The beat inside the beat.
 *
 * `focus` is the single biggest lever on whether the feed is any good, and it
 * has been a box on a settings page nobody visits. Asking here, with the
 * industry's own example already in the placeholder, is the difference between
 * a relevant feed on day one and a wall of major-label news.
 *
 * Skippable, because a blank focus is a working configuration. It just scores
 * worse, and saying so is more honest than pretending the field is required.
 */

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@totalaudiopromo/ui/app'
import { InlineAlert } from '@/components/InlineAlert'
import { industryBySlug } from '@/app/dashboard/settings/industries'
import type { OnboardingState } from '../WelcomeFlow'
import type { OnboardingStep } from '@/lib/domain/onboarding'

export function FocusStep({
  state,
  go,
  reload,
}: {
  state: OnboardingState
  go: (step: OnboardingStep) => void
  reload: () => Promise<void>
}) {
  const slug = state.industries[0]
  const industry = slug ? industryBySlug(slug) : undefined
  const [focus, setFocus] = useState(state.focus ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(text: string) {
    setSaving(true)
    setError(null)
    const res = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'focus', industry: slug, focus: text }),
    })
    const body = await res.json().catch(() => ({}))
    setSaving(false)

    if (!res.ok) {
      setError(body.error ?? 'Could not save that. Try again.')
      return
    }
    await reload()
    go('stories')
  }

  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-2">
        What corner of {industry?.name.split(' & ')[0].toLowerCase() ?? 'it'}?
      </h1>
      <p className="text-slate-300 mb-6">
        Two lines. This is what separates a story you would post about from one you would scroll
        past.
      </p>

      <label htmlFor="focus" className="block text-sm font-medium text-slate-200 mb-2">
        Your focus
      </label>
      <textarea
        id="focus"
        rows={4}
        value={focus}
        onChange={(e) => setFocus(e.target.value)}
        placeholder={industry?.focusExample}
        className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <p className="mt-2 text-xs text-slate-400">
        Say what you are not interested in too. The scorer uses both.
      </p>

      {error && <InlineAlert className="mt-4">{error}</InlineAlert>}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button onClick={() => save(focus)} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Continue
        </Button>
        {/* Skipping saves an empty focus rather than jumping the step, so the
            answer is recorded either way and coming back does not ask again. */}
        <button
          type="button"
          onClick={() => save('')}
          disabled={saving}
          className="text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
        >
          Skip for now
        </button>
      </div>
    </div>
  )
}
