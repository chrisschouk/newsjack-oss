'use client'

/**
 * A labelled group of settings cards.
 *
 * Settings was one flat scroll of seven cards with nothing to say which
 * belonged together, so the three that decide what gets watched were split up
 * by an unrelated one, and the largest section on the page (MCP, more than a
 * third of it) sat on the same footing as picking an industry. Someone here to
 * change a keyword had to scroll past all of it.
 *
 * Grouping is presentational only. Each card keeps its own heading, its own
 * state and its own save button, so nothing about how a setting is saved
 * changes by being inside a group.
 */

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

interface SettingsGroupProps {
  title: string
  /** One line on what this group is for. Skipped when the title says it. */
  description?: string
  /** Lets the group fold away. Used for Advanced, which most visits ignore. */
  collapsible?: boolean
  /** Only meaningful with `collapsible`. */
  defaultOpen?: boolean
  children: React.ReactNode
}

export function SettingsGroup({
  title,
  description,
  collapsible = false,
  defaultOpen = true,
  children,
}: SettingsGroupProps) {
  const [open, setOpen] = useState(defaultOpen)
  const contentId = useId()

  const heading = (
    <div className="text-left">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
      {description && <p className="text-sm text-slate-500 mt-0.5">{description}</p>}
    </div>
  )

  return (
    <section className="mb-8">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={contentId}
          className="w-full flex items-center justify-between gap-3 mb-3 py-1 group"
        >
          {heading}
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-slate-500 group-hover:text-slate-300 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className="mb-3">{heading}</div>
      )}

      {/*
        `hidden` rather than unmounting: the cards inside hold unsaved edits and
        fetch their own data, so folding a group away must not throw either
        one out.
      */}
      <div id={contentId} hidden={collapsible && !open}>
        {children}
      </div>
    </section>
  )
}
