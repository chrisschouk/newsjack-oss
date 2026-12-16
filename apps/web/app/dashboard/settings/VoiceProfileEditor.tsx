'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { Mic, Lock, Check, Loader2, Sparkles } from 'lucide-react'
import { getMyVoiceProfile, saveMyVoiceProfile } from './voice-actions'
import { VoiceSample } from './VoiceSample'
import { profileFromForm, splitSamplePosts, splitAvoidWords } from './voice-sample'
import { ControlDials } from '@/components/ControlDials'
import { DEFAULT_CONTROLS, resolveControls, type OutputControls } from '@/lib/controls'
import { hasVoiceSignal } from '@/lib/voice'

const SAMPLE_PLACEHOLDER = `Paste a few of your real posts here, one per blank line.

The more your actual writing the AI can see, the closer it gets to sounding like you.`

export function VoiceProfileEditor() {
  const [loading, setLoading] = useState(true)
  const [canEdit, setCanEdit] = useState(false)
  const [tone, setTone] = useState('')
  const [samples, setSamples] = useState('')
  const [avoid, setAvoid] = useState('')
  const [allowEmDashes, setAllowEmDashes] = useState(false)
  const [allowEmojis, setAllowEmojis] = useState(false)
  const [allowHashtags, setAllowHashtags] = useState(true)
  const [signOff, setSignOff] = useState('')
  const [controls, setControls] = useState<OutputControls>(DEFAULT_CONTROLS)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    getMyVoiceProfile().then((res) => {
      setCanEdit(res.canEdit)
      if (res.profile) {
        setTone(res.profile.tone ?? '')
        setSamples((res.profile.sample_posts ?? []).join('\n\n'))
        setAvoid((res.profile.avoid_words ?? []).join(', '))
        setAllowEmDashes(res.profile.allow_em_dashes)
        setAllowEmojis(res.profile.allow_emojis)
        setAllowHashtags(res.profile.allow_hashtags)
        setSignOff(res.profile.sign_off ?? '')
        // includeSource belongs in here with the other four. It was missing,
        // and `saveMyVoiceProfile` writes the dial back on every save, so a
        // user who had turned "Credit the source" on lost it the next time
        // they saved anything at all on this page.
        setControls(
          resolveControls(null, {
            heat: res.profile.default_heat,
            humanise: res.profile.default_humanise,
            formality: res.profile.default_formality,
            length: res.profile.default_length,
            includeSource: res.profile.default_include_source,
          })
        )
      }
      setLoading(false)
    })
  }, [])

  // The form as the sample panel and the signal check both read it.
  const formInput = {
    tone,
    samples,
    avoid,
    allowEmDashes,
    allowEmojis,
    allowHashtags,
    signOff,
    controls,
  }

  // Asked of lib/voice.ts rather than re-stated here. The copy of the rule that
  // used to live in this file counted only tone and sample posts, so a user
  // whose profile had a sign-off or words to avoid was warned they would get
  // the house voice while the generator was applying their voice.
  const hasSignal = hasVoiceSignal(profileFromForm(formInput))

  const handleSave = () => {
    setError(null)
    startTransition(async () => {
      const res = await saveMyVoiceProfile({
        tone,
        sample_posts: splitSamplePosts(samples),
        avoid_words: splitAvoidWords(avoid),
        allow_em_dashes: allowEmDashes,
        allow_emojis: allowEmojis,
        allow_hashtags: allowHashtags,
        sign_off: signOff,
        controls,
      })
      if (res.success) {
        setSaved(true)
        setTimeout(() => setSaved(false), 3000)
      } else {
        setError(res.error ?? 'Could not save.')
      }
    })
  }

  return (
    <div className="glass-card p-6 mb-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center">
          <Mic className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Your Voice</h2>
          <p className="text-sm text-slate-400">
            Your Jacks are written in this voice, so they sound like you, not AI.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-brand-400" />
        </div>
      ) : !canEdit ? (
        // Locked state for the free tier
        <div className="mt-4 rounded-xl border border-brand-500/20 bg-gradient-to-br from-brand-500/5 to-brand-500/0 p-6 text-center">
          <div className="w-12 h-12 rounded-full bg-brand-500/15 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-brand-400" />
          </div>
          <h3 className="text-base font-semibold text-slate-100 mb-1">
            Train NewsJack on your own voice
          </h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto mb-5">
            On the free plan, posts use NewsJack&apos;s house voice. Upgrade to give the AI your
            tone and real examples, so every Jack sounds unmistakably like you. The anti-slop rules
            still apply.
          </p>
          <Link
            href="/dashboard/billing"
            className="btn-gradient inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-medium"
          >
            <Sparkles className="w-4 h-4" />
            Upgrade to unlock your voice
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          <Field label="Tone & personality" hint="A line or two on how you sound.">
            <input
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              placeholder="e.g. Blunt, witty, insider. Short sentences. Never corporate."
              className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2.5 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </Field>

          <Field
            label="Your real posts"
            hint="Paste a few, separated by a blank line. This is the strongest signal."
          >
            <textarea
              value={samples}
              onChange={(e) => setSamples(e.target.value)}
              rows={7}
              placeholder={SAMPLE_PLACEHOLDER}
              className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
            />
          </Field>

          <Field label="Words & phrases to avoid" hint="Comma or line separated.">
            <input
              value={avoid}
              onChange={(e) => setAvoid(e.target.value)}
              placeholder="e.g. game-changer, leverage, unlock, dive in"
              className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2.5 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </Field>

          <div className="flex flex-wrap gap-3">
            <Toggle label="Allow em-dashes" checked={allowEmDashes} onChange={setAllowEmDashes} />
            <Toggle label="Allow emojis" checked={allowEmojis} onChange={setAllowEmojis} />
            <Toggle label="Allow hashtags" checked={allowHashtags} onChange={setAllowHashtags} />
          </div>

          <Field label="Sign-off" hint="Optional. A line you like to end on.">
            <input
              value={signOff}
              onChange={(e) => setSignOff(e.target.value)}
              placeholder="e.g. More soon."
              className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2.5 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </Field>

          <div className="pt-2 border-t border-white/5">
            <h3 className="text-sm font-medium text-slate-200 mt-4 mb-1">
              Default output settings
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Where every Jack starts. You can still change any of these for a single Post on its
              creation page. Whatever you pick here, the anti-slop rules stay on, including at
              Humanise: off.
            </p>
            <ControlDials value={controls} onChange={setControls} />
          </div>

          {!hasSignal && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
              Fill in at least one of tone, a real post, words to avoid or a sign-off. With all four
              empty your Jacks fall back to NewsJack&apos;s house voice, and the formatting toggles
              on their own will not make them sound like you. A tone and a couple of real posts are
              the strongest signal by a distance.
            </div>
          )}

          <VoiceSample input={formInput} ready={hasSignal} />

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleSave}
              disabled={isPending}
              className="btn-gradient px-5 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
            >
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Save voice
            </button>
            {saved && (
              <span className="text-sm text-emerald-400 flex items-center gap-1">
                <Check className="w-4 h-4" />
                Saved
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-200 mb-1">{label}</span>
      {hint && <span className="block text-xs text-slate-500 mb-2">{hint}</span>}
      {children}
    </label>
  )
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
        checked
          ? 'border-brand-500/40 bg-brand-500/15 text-slate-100'
          : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
      }`}
    >
      <span
        className={`w-4 h-4 rounded flex items-center justify-center ${
          checked ? 'bg-brand-500' : 'bg-white/10'
        }`}
      >
        {checked && <Check className="w-3 h-3 text-white" />}
      </span>
      {label}
    </button>
  )
}
