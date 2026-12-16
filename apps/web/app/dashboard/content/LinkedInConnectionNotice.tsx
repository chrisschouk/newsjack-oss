'use client'

/**
 * Warns that LinkedIn will need reconnecting, at the point where it still
 * costs nothing to know.
 *
 * The only place a dead connection used to surface was the Publish button,
 * because `invalid_at` is written when a publish attempt fails. By then the
 * draft has been generated, and on the free tier a generation is the whole
 * day's allowance. Learning at the Publish click is learning too late.
 *
 * Renders nothing when the connection is healthy, when LinkedIn is not the
 * selected platform, or while the check is still in flight, so it never
 * occupies space to say everything is fine.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'

interface ConnectedAccount {
  provider: string
  needsReconnect: boolean
  reconnectReason: 'failed' | 'expired' | null
}

const MESSAGES: Record<'failed' | 'expired', string> = {
  expired:
    'Your LinkedIn connection has expired. Reconnect it before you generate, or you will not be able to publish this post.',
  failed:
    'Your LinkedIn connection stopped working. Reconnect it before you generate, or you will not be able to publish this post.',
}

export function LinkedInConnectionNotice({ platform }: { platform: string }) {
  const [account, setAccount] = useState<ConnectedAccount | null>(null)

  useEffect(() => {
    let cancelled = false

    // Best-effort. A warning that fails to load must never block generating,
    // so there is no error state here: the Publish button still catches it.
    fetch('/api/social/accounts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        const linkedin = (data.accounts as ConnectedAccount[] | undefined)?.find(
          (a) => a.provider === 'linkedin'
        )
        setAccount(linkedin ?? null)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

  if (platform !== 'linkedin') return null
  if (!account?.needsReconnect) return null

  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
      <div className="text-sm text-amber-100">
        <p>{MESSAGES[account.reconnectReason ?? 'failed']}</p>
        <Link
          href="/dashboard/settings"
          className="mt-2 inline-block font-medium text-amber-300 underline underline-offset-2 hover:text-amber-200"
        >
          Reconnect LinkedIn in Settings
        </Link>
      </div>
    </div>
  )
}
