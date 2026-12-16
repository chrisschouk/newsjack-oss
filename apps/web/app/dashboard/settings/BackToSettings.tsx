import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'

/**
 * The way back to the settings hub from one of its three pages.
 *
 * The sidebar's Settings link goes to the hub, so without this a user two
 * clicks in has the browser back button and nothing else.
 */
export function BackToSettings() {
  return (
    <Link
      href="/dashboard/settings"
      className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-4"
    >
      <ChevronLeft className="w-4 h-4" />
      Settings
    </Link>
  )
}
