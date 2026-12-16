'use client'

/**
 * The four steps, and the state they share.
 *
 * The current step lives in the URL so back and refresh behave, and so a
 * half-finished run has somewhere to land. Which step is allowed is decided by
 * `stepFromParam`, not by the URL alone: a stale or hand-edited `?step=` cannot
 * jump past a step whose data is missing, because landing on the draft with no
 * stories is the empty dashboard this flow exists to prevent, one screen later.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { InlineAlert } from '@/components/InlineAlert'
import { stepFromParam, type OnboardingSignals, type OnboardingStep } from '@/lib/domain/onboarding'
import { Progress } from './Progress'
import { BRIEFING_INTENT_KEY } from '@/lib/signup-intent'
import { IndustryStep } from './steps/IndustryStep'
import { FocusStep } from './steps/FocusStep'
import { StoriesStep } from './steps/StoriesStep'
import { FirstJackStep } from './steps/FirstJackStep'
import type { OnboardingStory } from '@/app/api/onboarding/state'

export interface OnboardingState {
  step: OnboardingStep | null
  signals: OnboardingSignals
  industries: string[]
  focus: string | null
  stories: OnboardingStory[]
  tier: string
  industriesLimit: number
}

export function WelcomeFlow() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [state, setState] = useState<OnboardingState | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const res = await fetch('/api/onboarding')
    if (res.status === 401) {
      router.replace('/signin?redirect=%2Fwelcome')
      return
    }
    if (!res.ok) {
      setError('Could not load your setup. Refresh to try again.')
      return
    }
    setState((await res.json()) as OnboardingState)
  }, [router])

  useEffect(() => {
    void load()
  }, [load])

  // Signed up from "send me tomorrow's briefing": that was the opt-in, so the
  // account is subscribed as soon as there is a session to write it with.
  useEffect(() => {
    if (state) void honourBriefingIntent()
  }, [state])

  // Finished accounts have no business here. Sending them on rather than
  // rendering "all done" keeps one meaning for the route: it is the flow, not a
  // congratulations screen.
  useEffect(() => {
    if (state && state.step === null) router.replace('/dashboard')
  }, [state, router])

  function go(step: OnboardingStep) {
    router.replace(`/welcome?step=${step}`, { scroll: false })
  }

  if (error) {
    return (
      <Shell>
        <InlineAlert>{error}</InlineAlert>
      </Shell>
    )
  }

  if (!state) {
    return (
      <Shell>
        <div className="flex items-center gap-3 text-slate-400" aria-busy="true">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading your setup…</span>
        </div>
      </Shell>
    )
  }

  const step = stepFromParam(searchParams.get('step'), state.signals)
  if (!step) return <Shell>{null}</Shell>

  return (
    <Shell>
      <Progress step={step} />
      <StepBody step={step} state={state} go={go} reload={load} />
    </Shell>
  )
}

async function honourBriefingIntent() {
  let wanted = false
  try {
    wanted = window.sessionStorage.getItem(BRIEFING_INTENT_KEY) === '1'
    window.sessionStorage.removeItem(BRIEFING_INTENT_KEY)
  } catch {
    return
  }
  if (!wanted) return
  await fetch('/api/settings/briefing-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscribed: true }),
  }).catch(() => null)
}

/** One column, centred, comfortable to read. No sidebar: this is not the app yet. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-2xl">{children}</div>
    </main>
  )
}

interface StepProps {
  step: OnboardingStep
  state: OnboardingState
  go: (step: OnboardingStep) => void
  reload: () => Promise<void>
}

/**
 * The step table, kept as a switch so an added step is a compile error here
 * rather than a blank screen.
 */
function StepBody({ step, state, go, reload }: StepProps) {
  switch (step) {
    case 'industry':
      return <IndustryStep state={state} go={go} reload={reload} />
    case 'focus':
      return <FocusStep state={state} go={go} reload={reload} />
    case 'stories':
      return <StoriesStep state={state} go={go} reload={reload} />
    case 'first-jack':
      return <FirstJackStep state={state} reload={reload} />
  }
}
