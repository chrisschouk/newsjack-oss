'use client'

/**
 * The library filter bar. Pushes to the URL rather than holding its own list
 * state, so the server component does the filtering, links are shareable and
 * the back button behaves.
 */

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Search, X, Loader2 } from 'lucide-react'
import { FilterPills } from '@/components/FilterPills'
import { FilterAccordion, filterGroup } from '@/components/FilterAccordion'
import {
  PLATFORM_FILTERS,
  STATUS_FILTERS,
  WHEN_FILTERS,
  filtersToQuery,
  isDefaultFilters,
  SEARCH_MAX_LENGTH,
  type ContentFilters as Filters,
} from './filters'

export function ContentFilters({ filters }: { filters: Filters }) {
  const router = useRouter()
  const pathname = usePathname()
  const [isPending, startTransition] = useTransition()
  const [term, setTerm] = useState(filters.q)

  // Any filter change resets to page 1: staying on page 4 of a narrower result
  // set lands the user on an empty page that reads as "nothing matched".
  function apply(next: Partial<Filters>) {
    const merged: Filters = { ...filters, ...next, page: 1 }
    startTransition(() => router.replace(`${pathname}${filtersToQuery(merged)}`, { scroll: false }))
  }

  // Debounced so typing a phrase is one navigation, not one per keystroke.
  useEffect(() => {
    if (term === filters.q) return
    const timer = setTimeout(() => apply({ q: term }), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- apply closes over the current filters
  }, [term, filters.q])

  const showClear = !isDefaultFilters(filters)

  function clear() {
    setTerm('')
    startTransition(() => router.replace(pathname, { scroll: false }))
  }

  const groups = [
    filterGroup({
      key: 'platform',
      label: 'Platform',
      options: PLATFORM_FILTERS,
      value: filters.platform,
      onChange: (platform) => apply({ platform }),
    }),
    filterGroup({
      key: 'when',
      label: 'When',
      options: WHEN_FILTERS,
      value: filters.when,
      onChange: (when) => apply({ when }),
    }),
    filterGroup({
      key: 'status',
      label: 'Status',
      options: STATUS_FILTERS,
      value: filters.status,
      onChange: (status) => apply({ status }),
    }),
  ]

  // A card around the controls suits a wide screen. On a phone it was a box
  // inside a box, so the search stands alone there and the groups fold into
  // the accordion.
  return (
    <div className="mb-6 space-y-3 md:glass-card md:p-4 md:space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={term}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search post text"
          aria-label="Search post text"
          className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-9 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
        />
        {isPending && (
          <Loader2 className="w-4 h-4 text-slate-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      <FilterAccordion groups={groups} onClear={showClear ? clear : undefined} />

      <div className="hidden md:flex flex-wrap items-start gap-x-6 gap-y-3">
        <FilterPills
          label="Platform"
          options={PLATFORM_FILTERS}
          value={filters.platform}
          onChange={(platform) => apply({ platform })}
        />
        <FilterPills
          label="When"
          options={WHEN_FILTERS}
          value={filters.when}
          onChange={(when) => apply({ when })}
        />
        <FilterPills
          label="Status"
          options={STATUS_FILTERS}
          value={filters.status}
          onChange={(status) => apply({ status })}
        />
      </div>

      {showClear && (
        <button
          type="button"
          onClick={clear}
          className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          Clear filters
        </button>
      )}
    </div>
  )
}
