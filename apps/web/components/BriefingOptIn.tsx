'use client'

import { useEffect, useState } from 'react'
import { track } from '@/lib/analytics'
import { BRIEFING_SEND_UTC } from '@/lib/public-facts'

type Status = 'loading' | 'subscribed' | 'unsubscribed' | 'error'

/**
 * The opt-in for the morning email. On the free plan it carries the day's lead
 * story; paid plans receive the full briefing without opting in.
 */
export function BriefingOptIn() {
  const [status, setStatus] = useState<Status>('loading')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    fetch('/api/settings/briefing-email')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body: { status: 'subscribed' | 'unsubscribed' }) => live && setStatus(body.status))
      .catch(() => live && setStatus('error'))
    return () => {
      live = false
    }
  }, [])

  async function save(subscribed: boolean) {
    setSaving(true)
    const res = await fetch('/api/settings/briefing-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscribed }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) return setStatus('error')
    setStatus(subscribed ? 'subscribed' : 'unsubscribed')
    track('briefing_optin_saved', { subscribed })
  }

  if (status === 'loading') return null

  return (
    <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-sm font-semibold text-slate-100">The morning email</p>
      {status === 'subscribed' ? (
        <p className="mt-1 text-sm text-slate-300">
          You are on it. The lead story for your industry arrives at {BRIEFING_SEND_UTC} UTC.{' '}
          <button
            type="button"
            onClick={() => save(false)}
            disabled={saving}
            className="text-red-400 underline underline-offset-2 hover:text-red-300"
          >
            Stop sending it
          </button>
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-300">
            Get tomorrow&apos;s lead story for your industry by email at {BRIEFING_SEND_UTC} UTC.
            One email a morning, unsubscribe from any of them.
          </p>
          {status === 'error' && (
            <p className="mt-2 text-sm text-red-400">That did not save. Try again.</p>
          )}
          <button
            type="button"
            onClick={() => save(true)}
            disabled={saving}
            className="mt-3 rounded-lg border border-white/10 bg-white/10 px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/20 disabled:opacity-50"
          >
            Email me the morning briefing
          </button>
        </>
      )}
    </div>
  )
}
