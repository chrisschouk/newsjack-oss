'use client'

/**
 * The output dials — heat, humanise, length, register and source — rendered as
 * five segmented pill groups.
 *
 * Pills rather than sliders on purpose: there is no Slider primitive in
 * packages/ui, an unlabelled 0-4 track tells you nothing about what position 3
 * means, and small pills are far easier to hit on a phone than a drag handle.
 * The visual grammar copies the filter bar on the stories page.
 *
 * Lives here rather than in packages/ui because it reads NewsJack's own dial
 * labels from lib/controls.ts; that package is deliberately product-agnostic.
 */

import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, SlidersHorizontal, RotateCcw } from 'lucide-react'
import {
  DEFAULT_CONTROLS,
  FORMALITY_OPTIONS,
  HEAT_OPTIONS,
  HUMANISE_OPTIONS,
  LENGTH_OPTIONS,
  SOURCE_OPTIONS,
  controlsEqual,
  heatIsClamped,
  summariseControlsParts,
  type DialOption,
  type OutputControls,
} from '@/lib/controls'
import type { PostFormat } from '@/lib/formats'

interface DialRowProps<T> {
  label: string
  options: readonly DialOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Shown under the pills instead of the selected option's hint. */
  note?: string
  /** Extra classes on the row wrapper, for setting one row apart. */
  className?: string
  /** Label beside the pills, smaller pills, and hints on hover instead of on the page. */
  compact?: boolean
}

function DialRow<T extends string | number | boolean>({
  label,
  options,
  value,
  onChange,
  note,
  className = '',
  compact = false,
}: DialRowProps<T>) {
  const labelId = useId()
  const selected = options.find((o) => o.value === value) ?? options[0]

  return (
    <div
      className={`${compact ? 'sm:grid sm:grid-cols-[5.5rem_1fr] sm:items-start' : ''} ${className}`}
    >
      <span
        id={labelId}
        className={
          compact
            ? 'block text-xs font-medium text-slate-400 mb-1.5 sm:mb-0 sm:pt-1.5'
            : 'block text-sm font-medium text-slate-200 mb-2'
        }
      >
        {label}
      </span>
      <div>
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          className={
            compact
              ? 'flex flex-wrap gap-1'
              : 'flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-950/60 border border-white/5'
          }
        >
          {options.map((option) => {
            const isSelected = option.value === value
            return (
              <button
                key={String(option.value)}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onChange(option.value)}
                title={option.hint}
                className={`rounded-md transition-colors ${
                  compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
                } ${
                  isSelected
                    ? 'bg-brand-500/25 text-brand-300 border border-brand-500/30'
                    : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        {(!compact || note) && (
          <p className="text-xs text-slate-500 mt-1.5">{note ?? selected.hint}</p>
        )}
      </div>
    </div>
  )
}

export interface ControlDialsProps {
  value: OutputControls
  onChange: (value: OutputControls) => void
  /** The chosen format, so the heat row can warn when a hot-take format clamps it. */
  format?: PostFormat
  className?: string
  /** The tidy layout used on the generate page. Settings keeps the full one. */
  compact?: boolean
}

/** The five dial rows on their own, for the settings page. */
export function ControlDials({
  value,
  onChange,
  format,
  className = '',
  compact = false,
}: ControlDialsProps) {
  const set =
    <K extends keyof OutputControls>(key: K) =>
    (next: OutputControls[K]) =>
      onChange({ ...value, [key]: next })

  const clamped = format ? heatIsClamped(value.heat, format) : false

  return (
    <div className={`${compact ? 'space-y-3.5' : 'space-y-5'} ${className}`}>
      <DialRow
        compact={compact}
        label="Heat"
        options={HEAT_OPTIONS}
        value={value.heat}
        onChange={set('heat')}
        note={
          clamped
            ? `The ${format?.label} format is a hot take in its own right, so it keeps heat at Sharp or above.`
            : undefined
        }
      />
      <DialRow
        compact={compact}
        label="Humanise"
        options={HUMANISE_OPTIONS}
        value={value.humanise}
        onChange={set('humanise')}
      />
      <DialRow
        compact={compact}
        label="Length"
        options={LENGTH_OPTIONS}
        value={value.length}
        onChange={set('length')}
      />
      <DialRow
        compact={compact}
        label="Register"
        options={FORMALITY_OPTIONS}
        value={value.formality}
        onChange={set('formality')}
      />
      <DialRow
        compact={compact}
        label="Source"
        options={SOURCE_OPTIONS}
        value={value.includeSource}
        onChange={set('includeSource')}
        className={compact ? '' : 'pt-5 border-t border-white/5'}
      />
    </div>
  )
}

/**
 * The dial summary, with each setting held together on one line.
 *
 * The separator sits between the spans rather than inside them, so a line can
 * still break after a "·" the way it always did, and only whole settings move
 * down.
 */
function ControlSummary({ controls }: { controls: OutputControls }) {
  return (
    <>
      {summariseControlsParts(controls).map((part, i) => (
        <Fragment key={part}>
          {i > 0 && ' · '}
          <span className="whitespace-nowrap">{part}</span>
        </Fragment>
      ))}
    </>
  )
}

export interface OutputControlsPanelProps extends ControlDialsProps {
  /** The user's saved defaults, if they have any. Enables "reset to my defaults". */
  defaults?: OutputControls | null
}

/** What the trigger is called. One word, so the page stays quiet. */
const PANEL_LABEL = 'Style'

/**
 * The generate page's entry to the dials: one quiet row showing the current
 * settings. Opening it lays the dials over the page (a bottom sheet on a
 * phone, a popover from sm up) so the page underneath never shifts.
 */
export function OutputControlsPanel({
  value,
  onChange,
  format,
  defaults,
  className = '',
}: OutputControlsPanelProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const resetTarget = defaults ?? DEFAULT_CONTROLS
  const customised = !controlsEqual(value, resetTarget)

  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()
    const trigger = triggerRef.current
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      trigger?.focus()
    }
  }, [open])

  return (
    <div className={`relative mb-5 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left hover:border-white/20 transition-colors"
      >
        <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="flex-1 min-w-0 text-sm text-slate-400">
          <span className="font-medium text-slate-100">{PANEL_LABEL}</span>
          {' · '}
          <ControlSummary controls={value} />
        </span>
        {customised && (
          <span
            role="img"
            aria-label="Changed for this post"
            className="w-1.5 h-1.5 rounded-full bg-brand-400 shrink-0"
          />
        )}
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/60 sm:bg-transparent"
          />
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={`${PANEL_LABEL} settings`}
            tabIndex={-1}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl focus:outline-none sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[30rem] sm:max-h-none sm:rounded-xl"
          >
            <ControlDials value={value} onChange={onChange} format={format} compact />
            <div className="mt-5 flex items-center justify-between border-t border-white/5 pt-4">
              {customised ? (
                <button
                  type="button"
                  onClick={() => onChange(resetTarget)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {defaults ? 'Reset to my defaults' : 'Reset'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-white/10 px-4 py-1.5 text-sm text-white hover:bg-white/20 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
