'use client'

/**
 * What NewsJack watches for you: industries, the beat you cover inside each
 * one, and the keywords that ride on top.
 *
 * The three stay on one page deliberately. Focus renders from the saved
 * industries, keywords are gated on the same tier lookup, and one effect fans
 * out to the four server actions that load all of it. Splitting them further
 * would mean lifting that state somewhere for no gain to the reader.
 *
 * Each card owns the state only it uses, so this component holds the load, the
 * tier, and the industry set that Focus reads from, and nothing else.
 */

import { useState, useEffect, useTransition } from 'react'
import Link from 'next/link'
import { Settings, Plus, Check, Loader2, X, Crosshair } from 'lucide-react'
import { PageHeader } from '@totalaudiopromo/ui/app'
import {
  saveIndustries,
  getIndustries,
  getSubscriptionLimit,
  getKeywords,
  saveKeywords,
  getIndustryFocus,
  saveIndustryFocus,
} from '../actions'
import { INDUSTRIES, industryBySlug, industryName } from '../industries'
import { BackToSettings } from '../BackToSettings'
import { MAX_FOCUS_LENGTH } from '@/lib/focus'
import { InlineAlert } from '@/components/InlineAlert'
import { ConfirmStrip } from '@/components/ConfirmStrip'

const MAX_KEYWORDS = 25

export default function SourcesSettingsPage() {
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>([])
  const [savedIndustries, setSavedIndustries] = useState<string[]>([])
  const [limit, setLimit] = useState(1)
  const [tier, setTier] = useState('free')
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState(false)
  const [industriesError, setIndustriesError] = useState('')
  const [confirmingRemoval, setConfirmingRemoval] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [initialFocus, setInitialFocus] = useState<Record<string, string>>({})
  const [initialKeywords, setInitialKeywords] = useState<string[]>([])

  useEffect(() => {
    async function load() {
      const [industriesResult, limitResult, keywordsResult, focusResult] = await Promise.all([
        getIndustries(),
        getSubscriptionLimit(),
        getKeywords(),
        getIndustryFocus(),
      ])

      setSelectedIndustries(industriesResult.industries ?? [])
      setSavedIndustries(industriesResult.industries ?? [])
      setInitialKeywords(keywordsResult.keywords ?? [])
      setInitialFocus(focusResult.focus ?? {})
      setLimit(limitResult.limit)
      setTier(limitResult.tier)
      setLoading(false)
    }
    load()
  }, [])

  const atLimit = selectedIndustries.length >= limit

  /**
   * The limit case used to be a bare `return prev` inside the state updater, so
   * at the ceiling a click changed nothing and said nothing. The guard is now
   * outside the updater and the ceiling is explained under the grid.
   */
  const toggleIndustry = (id: string) => {
    const isSelected = selectedIndustries.includes(id)
    if (!isSelected && atLimit) return
    setSelectedIndustries((prev) => (isSelected ? prev.filter((i) => i !== id) : [...prev, id]))
    setSaved(false)
    // Changing the selection invalidates the question already on screen, which
    // names the industries the previous selection would have dropped.
    setConfirmingRemoval(false)
  }

  /** Which industries this save would drop, for the confirm question. */
  const removedIndustries = savedIndustries.filter((id) => !selectedIndustries.includes(id))

  const handleSave = () => {
    // Removing an industry stops monitoring and clears its feed, so it asks
    // first. It asks in the page rather than through window.confirm, which
    // blocks everything and puts the safe answer where the destructive one
    // usually sits on a Mac.
    if (removedIndustries.length > 0 && !confirmingRemoval) {
      setConfirmingRemoval(true)
      return
    }

    setConfirmingRemoval(false)
    setIndustriesError('')
    startTransition(async () => {
      const result = await saveIndustries(selectedIndustries)
      // The else branch is the point of this block. Without it a failed save
      // rendered nothing, changed no state, and left the user believing their
      // new industries were live while the feed carried on with the old set.
      if (result.success) {
        setSaved(true)
        setSavedIndustries(selectedIndustries)
        setTimeout(() => setSaved(false), 3000)
      } else {
        setIndustriesError(
          result.error || 'Could not save your industries. Nothing has changed. Try again.'
        )
      }
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
      </div>
    )
  }

  return (
    <div>
      <BackToSettings />
      <PageHeader
        title="Sources"
        description="Which industries we read for you, the beat you cover inside them, and the keywords that ride on top."
      />

      <IndustriesCard
        selected={selectedIndustries}
        limit={limit}
        tier={tier}
        atLimit={atLimit}
        saved={saved}
        pending={isPending}
        error={industriesError}
        confirming={confirmingRemoval ? removedIndustries.map(industryName).join(', ') : null}
        onCancelConfirm={() => setConfirmingRemoval(false)}
        onToggle={toggleIndustry}
        onSave={handleSave}
      />

      {savedIndustries.length > 0 && (
        <FocusCard savedIndustries={savedIndustries} initialFocus={initialFocus} />
      )}

      <KeywordsCard tier={tier} initialKeywords={initialKeywords} />
    </div>
  )
}

interface IndustriesCardProps {
  selected: string[]
  limit: number
  tier: string
  atLimit: boolean
  saved: boolean
  pending: boolean
  error: string
  /** The industries this save would drop, named, or null when nothing is dropped. */
  confirming: string | null
  onCancelConfirm: () => void
  onToggle: (id: string) => void
  onSave: () => void
}

function IndustriesCard({
  selected,
  limit,
  tier,
  atLimit,
  saved,
  pending,
  error,
  confirming,
  onCancelConfirm,
  onToggle,
  onSave,
}: IndustriesCardProps) {
  return (
    <div className="glass-card p-6 mb-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center">
          <Settings className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Industries</h2>
          <p className="text-sm text-slate-400">
            Select the industries you want to monitor for trending stories.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        {INDUSTRIES.map((industry) => (
          <IndustryTile
            key={industry.id}
            industry={industry}
            isSelected={selected.includes(industry.id)}
            isDisabled={!selected.includes(industry.id) && atLimit}
            limit={limit}
            onToggle={onToggle}
          />
        ))}
      </div>

      {atLimit && <IndustryLimitNotice limit={limit} tier={tier} />}

      {error && <InlineAlert className="mt-4">{error}</InlineAlert>}

      {confirming && (
        <ConfirmStrip
          className="mt-4"
          question={`Removing ${confirming} will stop monitoring it and clear its story feed.`}
          confirmLabel="Remove and save"
          busy={pending}
          onConfirm={onSave}
          onCancel={onCancelConfirm}
        />
      )}

      <div className="flex items-center justify-between pt-4 mt-2 border-t border-white/10">
        <p className="text-sm text-slate-400">
          {selected.length} of {limit} {limit === 1 ? 'industry' : 'industries'} selected (
          {tier.charAt(0).toUpperCase() + tier.slice(1)} tier)
        </p>
        <div className="flex items-center gap-3">
          {saved && (
            <span className="text-sm text-emerald-400 flex items-center gap-1">
              <Check className="w-4 h-4" />
              Saved
            </span>
          )}
          <button
            onClick={onSave}
            disabled={selected.length === 0 || pending}
            className="btn-gradient px-4 py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Industries
          </button>
        </div>
      </div>
    </div>
  )
}

function IndustryTile({
  industry,
  isSelected,
  isDisabled,
  limit,
  onToggle,
}: {
  industry: (typeof INDUSTRIES)[number]
  isSelected: boolean
  isDisabled: boolean
  limit: number
  onToggle: (id: string) => void
}) {
  const tone = isSelected
    ? 'border-brand-500 bg-brand-500/10'
    : isDisabled
      ? 'border-white/5 bg-white/5 opacity-50 cursor-not-allowed'
      : 'border-white/10 hover:border-white/20 bg-white/5'

  return (
    <button
      onClick={() => onToggle(industry.id)}
      disabled={isDisabled}
      title={isDisabled ? `Your plan watches ${limit} at a time. Deselect one first.` : undefined}
      className={`relative p-4 rounded-lg border-2 text-left transition-all ${tone}`}
    >
      {isSelected && (
        <div className="absolute top-3 right-3 w-6 h-6 bg-brand-500 rounded-full flex items-center justify-center">
          <Check className="w-4 h-4 text-white" />
        </div>
      )}
      <div
        className={`w-10 h-10 rounded-lg ${industry.color} flex items-center justify-center mb-3`}
      >
        <industry.icon className="w-5 h-5 text-white" />
      </div>
      <h3 className="font-medium text-slate-100">{industry.name}</h3>
      <p className="text-sm text-slate-400 mt-1">{industry.description}</p>
    </button>
  )
}

/** Says why the unpicked tiles have gone quiet, and where more of them come from. */
function IndustryLimitNotice({ limit, tier }: { limit: number; tier: string }) {
  return (
    <div className="rounded-lg border border-brand-500/25 bg-brand-500/10 px-4 py-3 text-sm text-slate-200">
      Your {tier} plan watches {limit} {limit === 1 ? 'industry' : 'industries'} at a time, so the
      rest are switched off until you deselect one.{' '}
      <Link href="/dashboard/billing" className="text-brand-300 font-medium hover:text-brand-200">
        See what the other plans watch
      </Link>
      .
    </div>
  )
}

function FocusCard({
  savedIndustries,
  initialFocus,
}: {
  savedIndustries: string[]
  initialFocus: Record<string, string>
}) {
  const [focus, setFocus] = useState<Record<string, string>>(initialFocus)
  const [savingFor, setSavingFor] = useState<string | null>(null)
  const [savedFor, setSavedFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [, startFocusTransition] = useTransition()

  const handleSave = (industryId: string) => {
    setError('')
    setSavingFor(industryId)
    startFocusTransition(async () => {
      const result = await saveIndustryFocus(industryId, focus[industryId] ?? '')
      setSavingFor(null)
      if (result.success) {
        setSavedFor(industryId)
        setTimeout(() => setSavedFor(null), 3000)
      } else {
        setError(result.error || 'Failed to save focus')
      }
    })
  }

  return (
    <div className="glass-card p-6 mb-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center">
          <Crosshair className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Your Focus</h2>
          <p className="text-sm text-slate-400">
            Describe the beat you actually cover in each category. Stories are scored against
            this, so a big story outside your beat ranks below a small one inside it.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {savedIndustries.map((id) => (
          <FocusField
            key={id}
            slug={id}
            value={focus[id] ?? ''}
            saving={savingFor === id}
            saved={savedFor === id}
            onChange={(value) => {
              setFocus((prev) => ({ ...prev, [id]: value }))
              setSavedFor(null)
            }}
            onSave={() => handleSave(id)}
          />
        ))}
      </div>

      {error && <p className="text-sm text-red-400 mt-4">{error}</p>}
    </div>
  )
}

function FocusField({
  slug,
  value,
  saving,
  saved,
  onChange,
  onSave,
}: {
  slug: string
  value: string
  saving: boolean
  saved: boolean
  onChange: (value: string) => void
  onSave: () => void
}) {
  const industry = industryBySlug(slug)
  if (!industry) return null

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-6 h-6 rounded ${industry.color} flex items-center justify-center`}>
          <industry.icon className="w-3.5 h-3.5 text-white" />
        </div>
        <label htmlFor={`focus-${slug}`} className="font-medium text-slate-100">
          {industry.name}
        </label>
      </div>
      <textarea
        id={`focus-${slug}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_FOCUS_LENGTH}
        rows={3}
        placeholder={`e.g. ${industry.focusExample}`}
        className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-brand-500 resize-y"
      />
      <div className="flex items-center justify-between mt-2">
        <p className="text-xs text-slate-500">
          {value.length}/{MAX_FOCUS_LENGTH}
          {value.trim() === '' && ' (leave blank to score against the whole category)'}
        </p>
        <div className="flex items-center gap-3">
          {saved && (
            <span className="text-sm text-emerald-400 flex items-center gap-1">
              <Check className="w-4 h-4" />
              Saved
            </span>
          )}
          <button
            onClick={onSave}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-sm text-slate-100 disabled:opacity-50 flex items-center gap-2"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

function KeywordsCard({ tier, initialKeywords }: { tier: string; initialKeywords: string[] }) {
  const [keywords, setKeywords] = useState<string[]>(initialKeywords)
  const [input, setInput] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, startKeywordsTransition] = useTransition()

  const addKeyword = () => {
    const value = input.trim()
    if (!value) return
    if (value.length > 50) {
      setError('Keywords must be 50 characters or fewer')
      return
    }
    if (keywords.some((k) => k.toLowerCase() === value.toLowerCase())) {
      setInput('')
      return
    }
    if (keywords.length >= MAX_KEYWORDS) {
      setError(`You can add up to ${MAX_KEYWORDS} keywords`)
      return
    }
    setKeywords((prev) => [...prev, value])
    setInput('')
    setError('')
    setSaved(false)
  }

  const removeKeyword = (keyword: string) => {
    setKeywords((prev) => prev.filter((k) => k !== keyword))
    setSaved(false)
  }

  const handleSave = () => {
    setError('')
    startKeywordsTransition(async () => {
      const result = await saveKeywords(keywords)
      if (result.success) {
        setSaved(true)
        setTimeout(() => setSaved(false), 3000)
      } else {
        setError(result.error || 'Failed to save keywords')
      }
    })
  }

  return (
    <div className="glass-card p-6 mb-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center">
          <Plus className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Custom Keywords</h2>
          <p className="text-sm text-slate-400">
            Add specific keywords to track within your industries.
          </p>
        </div>
      </div>

      {tier === 'free' ? (
        <div className="bg-white/5 rounded-lg p-6 text-center">
          <p className="text-slate-300 mb-2">
            Custom keywords are available on Creator plans and above.
          </p>
          <Link
            href="/dashboard/billing"
            className="text-brand-400 font-medium hover:text-brand-300"
          >
            Upgrade to add custom keywords
          </Link>
        </div>
      ) : (
        <div>
          <div className="flex gap-3 mb-4">
            <input
              type="text"
              aria-label="Add a keyword"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                addKeyword()
              }}
              maxLength={50}
              placeholder="Add a keyword and press Enter"
              className="flex-1 bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500/50 focus:ring-1 focus:ring-brand-500/50"
            />
            <button
              onClick={addKeyword}
              disabled={!input.trim() || keywords.length >= MAX_KEYWORDS}
              className="px-4 py-2 rounded-lg border border-white/10 bg-white/5 text-slate-100 hover:border-white/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>

          <KeywordChips keywords={keywords} onRemove={removeKeyword} />

          {error && <p className="text-sm text-red-400 mb-4">{error}</p>}

          <div className="flex items-center justify-between pt-4 border-t border-white/10">
            <p className="text-sm text-slate-400">
              {keywords.length} of {MAX_KEYWORDS} keywords
            </p>
            <div className="flex items-center gap-3">
              {saved && (
                <span className="text-sm text-emerald-400 flex items-center gap-1">
                  <Check className="w-4 h-4" />
                  Saved
                </span>
              )}
              <button
                onClick={handleSave}
                disabled={pending}
                className="btn-gradient px-4 py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {pending && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Keywords
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function KeywordChips({
  keywords,
  onRemove,
}: {
  keywords: string[]
  onRemove: (keyword: string) => void
}) {
  if (keywords.length === 0) {
    return (
      <p className="text-sm text-slate-500 mb-6">
        No keywords yet. Add some to track them within your industries.
      </p>
    )
  }

  return (
    <div className="flex flex-wrap gap-2 mb-6">
      {keywords.map((keyword) => (
        <span
          key={keyword}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-500/10 border border-brand-500/30 text-sm text-slate-100"
        >
          {keyword}
          <button
            onClick={() => onRemove(keyword)}
            className="text-slate-400 hover:text-white"
            aria-label={`Remove ${keyword}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </span>
      ))}
    </div>
  )
}
