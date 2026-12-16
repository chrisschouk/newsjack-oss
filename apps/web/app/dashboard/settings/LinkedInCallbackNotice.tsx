import { Check, AlertTriangle } from 'lucide-react'

/**
 * What LinkedIn's OAuth callback has to say, rendered wherever the user lands.
 *
 * `app/api/social/linkedin/callback/route.ts` hard-codes a redirect to
 * `/dashboard/settings` with the outcome in the query string, so the hub has to
 * render this even though connecting now lives on the destinations page. The
 * user arrives from a LinkedIn page with nowhere else to be told.
 *
 * Presentational on purpose: the hub reads the query string on the server and
 * `ConnectedAccounts` reads it through `useSearchParams`, and both hand the
 * same two values to the same component rather than keeping two copies of the
 * wording.
 */

interface LinkedInCallbackNoticeProps {
  /** The `linkedin` query parameter: connected, error, cancelled, or absent. */
  status: string | null
  /** The `message` query parameter, which carries LinkedIn's own words. */
  message: string | null
  className?: string
}

export function LinkedInCallbackNotice({
  status,
  message,
  className = '',
}: LinkedInCallbackNoticeProps) {
  if (status === 'connected') {
    return (
      <div
        className={`rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 flex items-start gap-2 ${className}`}
      >
        <Check className="w-4 h-4 mt-0.5 shrink-0" />
        <span>LinkedIn connected. Your posts now have a Publish button in the library.</span>
      </div>
    )
  }

  if (status === 'error' || status === 'cancelled') {
    return (
      <div
        className={`rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 flex items-start gap-2 ${className}`}
      >
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>{message || 'The connection did not complete.'}</span>
      </div>
    )
  }

  return null
}
