'use client'

/**
 * Step 4. End on a post, not a settings page.
 *
 * The product is a draft in your voice about a story from this morning.
 * Onboarding should end holding one.
 *
 * Two things this screen must say out loud. It spends the free tier's one
 * generation for the day, so it says so before the button rather than after.
 * And nothing NewsJack writes ever posts on its own, so the finish line names
 * that too: publishing is always a click from a person.
 *
 * LinkedIn is offered only once the draft is saved and the run is stamped
 * complete. The OAuth callback hard-codes a return to /dashboard/settings and
 * takes no return URL, so connecting mid-step would drop the reader out of the
 * flow; connecting from the end just finishes them somewhere sensible.
 */

import { useState } from 'react'
import { Linkedin, Loader2 } from 'lucide-react'
import { Button } from '@totalaudiopromo/ui/app'
import { BriefingOptIn } from '@/components/BriefingOptIn'
import { InlineAlert } from '@/components/InlineAlert'
import type { OnboardingState } from '../WelcomeFlow'
import type { OnboardingStory } from '@/app/api/onboarding/state'

/** Same thresholds the dashboard and stories screens use. */
function relevanceClass(score: number | null): string {
  if (score !== null && score >= 0.7) return 'text-emerald-400'
  if (score !== null && score >= 0.4) return 'text-yellow-400'
  return 'text-slate-400'
}

function StoryChoice({
  story,
  selected,
  onSelect,
}: {
  story: OnboardingStory
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-xl border p-4 text-left transition-colors ${
        selected
          ? 'border-brand-500/55 bg-brand-500/10'
          : 'border-white/10 bg-white/[0.03] hover:border-white/20'
      }`}
    >
      <span className="block text-sm font-semibold leading-snug text-slate-100">{story.title}</span>
      <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className={relevanceClass(story.relevance_score)}>
          {Math.round((story.relevance_score ?? 0) * 100)} relevance
        </span>
        {story.source_name && <span>· {story.source_name}</span>}
      </span>
    </button>
  )
}

export function FirstJackStep({
  state,
  reload,
}: {
  state: OnboardingState
  reload: () => Promise<void>
}) {
  const [chosen, setChosen] = useState<string | null>(state.stories[0]?.id ?? null)
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [finished, setFinished] = useState(false)

  async function generate() {
    if (!chosen) return
    setBusy(true)
    setError(null)

    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storyId: chosen, platform: 'linkedin', source: 'web' }),
    })
    const body = await res.json().catch(() => ({}))
    setBusy(false)

    if (!res.ok) {
      // 429 is the daily cap. On the free tier that is one a day, so a user who
      // already generated today gets here with nothing to spend. Say so and let
      // them leave rather than stranding them on a dead button.
      setError(
        res.status === 429
          ? "You have used today's generation. Your setup is saved, and there is a fresh one tomorrow."
          : (body.error ?? 'Could not write that post. Try again.')
      )
      return
    }

    setDraft(body.content as string)
  }

  async function finish() {
    setBusy(true)
    await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'complete' }),
    })
    setBusy(false)
    setFinished(true)
    // Deliberately no reload. Completing sets onboarded_at, so the next GET
    // reports the run as finished, and WelcomeFlow sends a finished account to
    // the dashboard — which would blow straight past this last panel and the
    // LinkedIn offer on it. Nothing else on screen needs the fresh state: the
    // only things left are links away from here.
  }

  if (finished) return <FinishedPanel />
  if (draft) return <DraftPanel draft={draft} busy={busy} onSave={finish} />
  if (state.stories.length === 0) return <NoStoriesPanel busy={busy} onLeave={finish} />

  return (
    <ChoosePanel
      state={state}
      chosen={chosen}
      onChoose={setChosen}
      onGenerate={generate}
      onSkip={finish}
      busy={busy}
      error={error}
    />
  )
}

/** The finish line. LinkedIn appears only here, once the run is complete. */
function FinishedPanel() {
  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-2">Saved to your library.</h1>
      <p className="text-slate-300 mb-6">
        Want to post it from NewsJack? Connecting LinkedIn takes one step, and nothing goes out
        without you pressing Publish.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/api/social/linkedin/connect"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
        >
          <Linkedin className="h-4 w-4" />
          Connect LinkedIn
        </a>
        <a href="/dashboard" className="px-2 py-2.5 text-sm text-slate-400 hover:text-slate-200">
          Go to my dashboard
        </a>
      </div>
      <BriefingOptIn />
    </div>
  )
}

function DraftPanel({ draft, busy, onSave }: { draft: string; busy: boolean; onSave: () => void }) {
  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-2">
        Here is your first jack.
      </h1>
      <p className="text-slate-300 mb-6">Edit it any time from your library before you post.</p>

      <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">{draft}</p>
      </div>

      <p className="mb-5 text-xs text-slate-400">
        Nothing posts on its own. Publishing always takes a click from you.
      </p>

      <Button onClick={onSave} disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Save to my library
      </Button>
    </div>
  )
}

function NoStoriesPanel({ busy, onLeave }: { busy: boolean; onLeave: () => void }) {
  return (
    <div>
      <InlineAlert tone="info" className="mb-6">
        No stories have landed yet. The scan runs every five minutes and your dashboard fills as
        they arrive.
      </InlineAlert>
      <Button onClick={onLeave} disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Go to my dashboard
      </Button>
    </div>
  )
}

function ChoosePanel({
  state,
  chosen,
  onChoose,
  onGenerate,
  onSkip,
  busy,
  error,
}: {
  state: OnboardingState
  chosen: string | null
  onChoose: (id: string) => void
  onGenerate: () => void
  onSkip: () => void
  busy: boolean
  error: string | null
}) {
  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 mb-2">
        {state.stories.length} {state.stories.length === 1 ? 'story' : 'stories'}. Here is the
        strongest.
      </h1>
      <p className="text-slate-300 mb-6">
        Pick one and NewsJack writes the post.{' '}
        {state.tier === 'free' && <>This uses today&apos;s free generation.</>}
      </p>

      <div className="mb-6 space-y-2.5">
        {state.stories.map((story) => (
          <StoryChoice
            key={story.id}
            story={story}
            selected={chosen === story.id}
            onSelect={() => onChoose(story.id)}
          />
        ))}
      </div>

      {error && <InlineAlert className="mb-4">{error}</InlineAlert>}

      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={onGenerate} disabled={!chosen || busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Write the post
        </Button>
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className="text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
        >
          Skip, take me to the dashboard
        </button>
      </div>
    </div>
  )
}
