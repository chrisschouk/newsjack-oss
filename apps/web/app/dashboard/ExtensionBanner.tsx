'use client'

import { useEffect, useState } from 'react'
import { Chrome, X } from 'lucide-react'
import { CHROME_STORE_URL, EXTENSION_CONNECT_PATH } from '@/lib/links'

const DISMISS_KEY = 'newsjack_extension_banner_dismissed'

/**
 * One-time nudge to install the Chrome extension. Dismissal is remembered in
 * localStorage so it doesn't nag returning users.
 */
export default function ExtensionBanner() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    setShow(localStorage.getItem(DISMISS_KEY) !== '1')
  }, [])

  if (!show) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1')
    setShow(false)
  }

  return (
    <div className="mb-6 glass-card rounded-xl p-4 sm:p-5 flex items-start gap-4 border border-red-500/20">
      <div className="w-10 h-10 rounded-lg bg-red-500/20 flex items-center justify-center shrink-0">
        <Chrome className="w-5 h-5 text-red-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-100">Create a Jack from any article</p>
        <p className="text-sm text-slate-300 mt-1">
          Install the NewsJack Chrome extension to newsjack the page you&apos;re reading in one
          click.
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <a
            href={CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-gradient px-4 py-2 rounded-lg text-sm font-semibold transition-all"
          >
            Get the extension
          </a>
          <a
            href={EXTENSION_CONNECT_PATH}
            className="text-sm text-slate-300 hover:text-white transition-colors"
          >
            Already installed? Connect this browser
          </a>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
