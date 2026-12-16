'use client'

/**
 * The approval step. A draft reaches LinkedIn because someone pressed this and
 * confirmed; nothing in the codebase publishes on a schedule.
 *
 * Two-step on purpose. Publishing cannot be undone from inside NewsJack, so a
 * misplaced click on a card in a long library should not put a post on someone's
 * profile.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Linkedin, Loader2, ExternalLink, AlertTriangle } from 'lucide-react'

interface PublishError {
  message: string
  /** Set when the fix is reconnecting the account rather than trying again. */
  needsReconnect: boolean
}

export function PublishButton({
  contentId,
  platform,
  publishedUrl,
}: {
  contentId: string
  platform: string
  publishedUrl: string | null
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState<PublishError | null>(null)
  const [url, setUrl] = useState<string | null>(publishedUrl)

  // Only LinkedIn can be published from here. Everything else keeps the copy
  // button it has always had.
  if (platform !== 'linkedin') return null

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-slate-300 hover:border-white/20 transition-colors"
      >
        View on LinkedIn
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    )
  }

  async function publish() {
    setPublishing(true)
    setError(null)
    try {
      const res = await fetch('/api/social/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content_id: contentId }),
      })
      const data = await res.json()

      if (res.ok) {
        setUrl(data.url ?? null)
        setConfirming(false)
        router.refresh()
        return
      }

      // Already posted is not really an error: show where it went.
      if (data.failure === 'already-posted' && data.url) {
        setUrl(data.url)
        setConfirming(false)
        return
      }

      setError({
        message: data.error || 'The post could not be published.',
        needsReconnect: data.failure === 'needs-reconnect' || data.failure === 'not-connected',
      })
      setConfirming(false)
    } catch {
      setError({
        message: 'Could not reach NewsJack. The post was not sent.',
        needsReconnect: false,
      })
      setConfirming(false)
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5 sm:items-end">
      {confirming ? (
        <span className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={publish}
            disabled={publishing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-50"
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Publish now
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={publishing}
            className="px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
          >
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/10 text-slate-200 hover:border-blue-500/40 transition-colors"
        >
          <Linkedin className="w-4 h-4 text-blue-400" />
          Publish
        </button>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1 text-xs text-amber-300 sm:max-w-[16rem] sm:text-right"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {error.message}
            {error.needsReconnect && (
              <>
                {' '}
                <a href="/dashboard/settings" className="underline hover:text-amber-200">
                  Open Settings
                </a>
              </>
            )}
          </span>
        </p>
      )}
    </div>
  )
}
