import { ONBOARDING_STEPS, type OnboardingStep } from '@/lib/domain/onboarding'

/** How far through, as four bars. Filled means done or current. */
export function Progress({ step }: { step: OnboardingStep }) {
  const reached = ONBOARDING_STEPS.indexOf(step)

  return (
    <div
      className="flex gap-1.5 mb-8"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={ONBOARDING_STEPS.length}
      aria-valuenow={reached + 1}
      aria-label={`Step ${reached + 1} of ${ONBOARDING_STEPS.length}`}
    >
      {ONBOARDING_STEPS.map((name, i) => (
        <span
          key={name}
          className={`h-1 flex-1 rounded-full ${i <= reached ? 'bg-gradient-to-r from-brand-500 to-rose-600' : 'bg-white/10'}`}
        />
      ))}
    </div>
  )
}
