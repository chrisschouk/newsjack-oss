'use client'

/**
 * Connecting a LinkedIn account, so an approved draft can be published from
 * inside NewsJack instead of copied across by hand.
 *
 * LinkedIn only, deliberately. X moved to pay-per-use in February 2026 at
 * $0.015 a post and $0.200 for a post carrying a link, and a newsjack usually
 * carries the link to the story it is reacting to, so who pays for X is a
 * commercial decision rather than a coding one. The note at the bottom says so
 * rather than leaving a dead "coming soon" row.
 */

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Linkedin, Loader2, ExternalLink } from 'lucide-react'
import { LinkedInCallbackNotice } from './LinkedInCallbackNotice'

interface ConnectedAccount {
  provider: 'linkedin'
  displayName: string | null
  connectedAt: string
  needsReconnect: boolean
}

export function ConnectedAccounts() {
  const searchParams = useSearchParams()
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [available, setAvailable] = useState(true)
  const [loading, setLoading] = useState(true)
  const [disconnecting, setDisconnecting] = useState(false)

  // The callback redirects back here with the outcome, because the user
  // arrives from a LinkedIn page and has nowhere else to be told.
  const callbackStatus = searchParams.get('linkedin')
  const callbackMessage = searchParams.get('message')

  useEffect(() => {
    let cancelled = false
    fetch('/api/social/accounts')
      .then((res) => (res.ok ? res.json() : { accounts: [], available: false }))
      .then((data) => {
        if (cancelled) return
        setAccounts(data.accounts ?? [])
        setAvailable(data.available ?? false)
      })
      .catch(() => {
        if (!cancelled) setAvailable(false)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [callbackStatus])

  const linkedin = accounts.find((a) => a.provider === 'linkedin')

  async function disconnect() {
    setDisconnecting(true)
    try {
      await fetch('/api/social/accounts?provider=linkedin', { method: 'DELETE' })
      setAccounts((prev) => prev.filter((a) => a.provider !== 'linkedin'))
    } finally {
      setDisconnecting(false)
    }
  }

  return (
    <div className="glass-card p-6 mb-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center">
          <Linkedin className="w-5 h-5 text-blue-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Publishing</h2>
          <p className="text-sm text-slate-400">
            Connect LinkedIn and publish an approved draft without leaving NewsJack.
          </p>
        </div>
      </div>

      <LinkedInCallbackNotice
        status={callbackStatus}
        message={callbackMessage}
        className="mb-4"
      />

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Checking connections
        </div>
      ) : !available ? (
        <p className="text-sm text-slate-400">
          Publishing is not switched on for this deployment yet.
        </p>
      ) : linkedin ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100">
              {linkedin.displayName || 'LinkedIn account'}
            </p>
            <p className="text-xs text-slate-400">
              {linkedin.needsReconnect
                ? 'This connection has stopped working. Reconnect to publish again.'
                : `Connected ${new Date(linkedin.connectedAt).toLocaleDateString('en-GB')}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {linkedin.needsReconnect && (
              <a
                href="/api/social/linkedin/connect"
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
              >
                Reconnect
              </a>
            )}
            <button
              onClick={disconnect}
              disabled={disconnecting}
              className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-sm text-slate-300 hover:border-white/20 transition-colors disabled:opacity-50"
            >
              {disconnecting ? 'Disconnecting' : 'Disconnect'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <a
            href="/api/social/linkedin/connect"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
          >
            <Linkedin className="w-4 h-4" />
            Connect LinkedIn
          </a>
          <p className="text-xs text-slate-500">
            NewsJack asks for permission to post on your behalf and nothing else. It cannot read
            your feed, your connections or your messages.
          </p>
        </div>
      )}

      <p className="mt-4 pt-4 border-t border-white/10 text-xs text-slate-500">
        Nothing is published without you pressing Publish on the draft. There is no X publishing
        yet: X charges $0.20 per post containing a link, and a jack usually carries one, so it needs
        a pricing decision before it makes sense to build.{' '}
        <a
          href="https://docs.x.com/x-api/getting-started/pricing"
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-400 hover:text-slate-300 inline-flex items-center gap-0.5"
        >
          X pricing
          <ExternalLink className="w-3 h-3" />
        </a>
      </p>
    </div>
  )
}
