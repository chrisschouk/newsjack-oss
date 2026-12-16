'use client'

/**
 * The phone-width filter bar: one inset list, a row per group, the current
 * choice on every row, and one row open at a time.
 *
 * On 5 Sep 2026 the pill rows were measured at 390 wide taking about 40% of
 * the first screen on Post Library, with the first post starting below the
 * fold (TOT-448). Phones already have an idiom for a short list of settings
 * that each open into their options, so this is that idiom rather than a new
 * one. It renders only below `md`; each page keeps its pill rows for wider
 * screens.
 */

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PillSet, selectedValues, type PillOption, type PillValue } from './FilterPills'

export type FilterAccordionGroup = {
  key: string
  label: string
  options: readonly PillOption<PillValue>[]
  value: PillValue | readonly PillValue[]
  onChange: (value: PillValue) => void
}

/**
 * Erases a group's value type so groups over different unions can share one
 * list. The cast is sound because `PillSet` only ever calls `onChange` with a
 * value taken from `options`, which are typed as `T`.
 */
export function filterGroup<T extends PillValue>(group: {
  key: string
  label: string
  options: readonly PillOption<T>[]
  value: T | readonly T[]
  onChange: (value: T) => void
}): FilterAccordionGroup {
  return { ...group, onChange: (value) => group.onChange(value as T) }
}

/** What a closed row shows: the chosen label, or "All" when every option is chosen. */
export function summariseSelection(
  options: readonly PillOption<PillValue>[],
  value: PillValue | readonly PillValue[]
): string {
  const selected = selectedValues(value)
  const labels = options.filter((option) => selected.has(option.value)).map((o) => o.label)
  if (Array.isArray(value) && labels.length === options.length) return 'All'
  return labels.join(', ') || 'All'
}

export function FilterAccordion({
  groups,
  onClear,
}: {
  groups: FilterAccordionGroup[]
  /** Renders a Clear control in the header when given. */
  onClear?: () => void
}) {
  const [openKey, setOpenKey] = useState<string | null>(null)

  return (
    <div className="md:hidden">
      <div className="flex items-baseline justify-between mb-1.5 px-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Filters
        </span>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-brand-300 py-1 hover:text-brand-200 transition-colors"
          >
            Clear
          </button>
        )}
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] overflow-hidden">
        {groups.map((group) => (
          <AccordionRow
            key={group.key}
            group={group}
            open={openKey === group.key}
            onToggle={() => setOpenKey(openKey === group.key ? null : group.key)}
            onClose={() => setOpenKey(null)}
          />
        ))}
      </div>
    </div>
  )
}

function AccordionRow({
  group,
  open,
  onToggle,
  onClose,
}: {
  group: FilterAccordionGroup
  open: boolean
  onToggle: () => void
  onClose: () => void
}) {
  const panelId = `filter-${group.key}`
  const toggleable = Array.isArray(group.value)

  // A single choice is finished the moment it is made; a toggle list stays
  // open so a second industry can be added without reopening the row.
  function choose(value: PillValue) {
    group.onChange(value)
    if (!toggleable) onClose()
  }

  return (
    <div className="border-t border-white/5 first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className={`flex w-full items-center gap-3 min-h-[48px] px-3.5 text-left text-sm ${
          open ? 'bg-white/[0.03]' : ''
        }`}
      >
        <span className="font-medium text-slate-100 shrink-0">{group.label}</span>
        <span
          className={`flex-1 truncate text-right ${open ? 'text-brand-300' : 'text-slate-400'}`}
        >
          {summariseSelection(group.options, group.value)}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div id={panelId} className="px-2.5 pb-3 pt-0.5 bg-white/[0.03]">
          <PillSet options={group.options} value={group.value} onChange={choose} />
        </div>
      )}
    </div>
  )
}
