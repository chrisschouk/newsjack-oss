import { describe, it, expect } from 'vitest'
import {
  ONBOARDING_STEPS,
  UNKNOWN_SIGNALS,
  isOnboardingStep,
  needsOnboarding,
  resumeStep,
  stepFromParam,
  type OnboardingSignals,
} from './onboarding'

/** A brand-new account: signed up, nothing configured, nothing scanned. */
const NEW_ACCOUNT: OnboardingSignals = {
  onboardedAt: null,
  hasActiveIndustry: false,
  hasStories: false,
  hasDraft: false,
}

const signals = (over: Partial<OnboardingSignals> = {}): OnboardingSignals => ({
  ...NEW_ACCOUNT,
  ...over,
})

describe('which step to open on', () => {
  it('starts a new account at the industry step', () => {
    expect(resumeStep(NEW_ACCOUNT)).toBe('industry')
  })

  it('asks for focus once an industry is saved', () => {
    expect(resumeStep(signals({ hasActiveIndustry: true }))).toBe('focus')
  })

  it('goes to the draft once stories exist', () => {
    expect(resumeStep(signals({ hasActiveIndustry: true, hasStories: true }))).toBe('first-jack')
  })

  it('is finished when a draft has been written', () => {
    expect(
      resumeStep(signals({ hasActiveIndustry: true, hasStories: true, hasDraft: true }))
    ).toBeNull()
  })

  it('is finished the moment onboarded_at is set, whatever else is missing', () => {
    // Someone who skipped to the dashboard from step 3 has completed the flow
    // on their own terms and must not be pulled back into it.
    expect(resumeStep(signals({ onboardedAt: '2026-09-01T09:00:00Z' }))).toBeNull()
  })
})

describe('the sequences the last_manual_scan_at stamp got wrong', () => {
  // Each of these is why the flow reads row existence instead of that stamp.

  it('does not send a user to the draft when a scan failed after stamping', () => {
    // /api/engine/scan writes last_manual_scan_at before calling runScan, so a
    // throw leaves the stamp set and no stories written.
    expect(resumeStep(signals({ hasActiveIndustry: true, hasStories: false }))).toBe('focus')
  })

  it('does not skip focus for someone who pressed Refresh on the stories page', () => {
    // The Refresh button posts to the same endpoint and sets the same stamp.
    // Reading the stamp would have jumped this user past the focus question.
    expect(resumeStep(signals({ hasActiveIndustry: true }))).toBe('focus')
  })

  it('moves on when the cron found stories without any manual scan', () => {
    // The five-minute cron uses GET and never stamps, so stories can exist
    // while the stamp is null. Row existence sees them; the stamp would not.
    expect(resumeStep(signals({ hasActiveIndustry: true, hasStories: true }))).toBe('first-jack')
  })
})

describe('who gets sent to /welcome', () => {
  it('sends an account that has never finished and has nothing configured', () => {
    expect(needsOnboarding(NEW_ACCOUNT)).toBe(true)
  })

  it('leaves an existing account alone, even though it never onboarded', () => {
    // The two production accounts with industries predate the flow and have a
    // null onboarded_at. Requiring onboarded_at alone would drag them in.
    expect(needsOnboarding(signals({ hasActiveIndustry: true }))).toBe(false)
  })

  it('leaves an account that finished but later cleared its industries', () => {
    expect(
      needsOnboarding(signals({ onboardedAt: '2026-09-01T09:00:00Z', hasActiveIndustry: false }))
    ).toBe(false)
  })

  it('never redirects when the state could not be read', () => {
    // Between a merge and its migration the onboarded_at select fails. A
    // dashboard that renders is better than one that redirects on a guess.
    expect(needsOnboarding(UNKNOWN_SIGNALS)).toBe(false)
    expect(resumeStep(UNKNOWN_SIGNALS)).toBeNull()
  })
})

describe('the step named in the URL', () => {
  const midway = signals({ hasActiveIndustry: true, hasStories: true })

  it('honours a step at or behind where the account actually is', () => {
    expect(stepFromParam('industry', midway)).toBe('industry')
    expect(stepFromParam('focus', midway)).toBe('focus')
    expect(stepFromParam('first-jack', midway)).toBe('first-jack')
  })

  it('refuses to jump past a step whose data is missing', () => {
    // Landing on the draft with no stories is the empty dashboard this flow
    // exists to prevent, one screen further in.
    expect(stepFromParam('first-jack', NEW_ACCOUNT)).toBe('industry')
    expect(stepFromParam('stories', signals({ hasActiveIndustry: false }))).toBe('industry')
  })

  it('lets the flow move forward to the scan step', () => {
    // The regression this exists for. `resumeStep` never returns 'stories',
    // because scanning leaves the same trace as skipping focus. Bounding the
    // URL against the resume point looked equivalent and sent 'stories' back to
    // 'focus', so the flow sat between the two for ever. The e2e caught it.
    const afterFocus = signals({ hasActiveIndustry: true, hasStories: false })
    expect(resumeStep(afterFocus)).toBe('focus')
    expect(stepFromParam('stories', afterFocus)).toBe('stories')
  })

  it('refuses the scan step to an account with no industry to scan for', () => {
    expect(stepFromParam('stories', NEW_ACCOUNT)).toBe('industry')
  })

  it('falls back to the resume point for anything unrecognised', () => {
    expect(stepFromParam('voice', midway)).toBe('first-jack')
    expect(stepFromParam(undefined, midway)).toBe('first-jack')
    expect(stepFromParam(null, NEW_ACCOUNT)).toBe('industry')
  })

  it('returns null for a finished account whatever the URL asks for', () => {
    const done = signals({ onboardedAt: '2026-09-01T09:00:00Z' })
    expect(stepFromParam('industry', done)).toBeNull()
  })
})

describe('the step list itself', () => {
  it('is the four steps, in the order they are walked', () => {
    expect([...ONBOARDING_STEPS]).toEqual(['industry', 'focus', 'stories', 'first-jack'])
  })

  it('recognises its own steps and nothing else', () => {
    for (const step of ONBOARDING_STEPS) expect(isOnboardingStep(step), step).toBe(true)
    expect(isOnboardingStep('voice')).toBe(false)
    expect(isOnboardingStep('')).toBe(false)
    expect(isOnboardingStep(null)).toBe(false)
  })
})
