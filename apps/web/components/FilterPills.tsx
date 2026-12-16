'use client'

/**
 * A labelled row of mutually exclusive (or, with `multiple`, toggleable) pills.
 *
 * The stories feed and the content library each had their own copy, and the
 * two had drifted in size, colour and label placement, so the same "last 24
 * hours" control looked like two different products a click apart. This is
 * the one version both use.
 *
 * `PillSet` is the row without its label, so the phone accordion in
 * FilterAccordion.tsx can open a group into the same pills without a second
 * copy of their styling.
 */

export type PillValue = string | number

export interface PillOption<T extends PillValue> {
  value: T
  label: string
}

interface PillSetProps<T extends PillValue> {
  options: readonly PillOption<T>[]
  /** The selected value, or the selected values when toggleable. */
  value: T | readonly T[]
  onChange: (value: T) => void
  /** Stretch the pills to fill the row on narrow screens. */
  fill?: boolean
}

interface FilterPillsProps<T extends PillValue> extends PillSetProps<T> {
  label: string
  className?: string
}

export function selectedValues<T extends PillValue>(value: T | readonly T[]): Set<T> {
  return new Set<T>(Array.isArray(value) ? (value as readonly T[]) : [value as T])
}

export function PillSet<T extends PillValue>({
  options,
  value,
  onChange,
  fill = false,
}: PillSetProps<T>) {
  const selected = selectedValues(value)

  return (
    <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-950/60 border border-white/5">
      {options.map((option) => {
        const isActive = selected.has(option.value)
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap rounded-md border transition-colors ${
              fill ? 'flex-1 text-center' : ''
            } ${
              isActive
                ? 'bg-brand-500/20 border-brand-500/30 text-brand-300'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function FilterPills<T extends PillValue>({
  label,
  options,
  value,
  onChange,
  fill = false,
  className = '',
}: FilterPillsProps<T>) {
  return (
    <div role="group" aria-label={label} className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <PillSet options={options} value={value} onChange={onChange} fill={fill} />
    </div>
  )
}
