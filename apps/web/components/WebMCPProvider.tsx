'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { hostedOperationTools, listHostedOperations } from '@/lib/webmcp/hosted-operations'
import { getModelContext } from '@/lib/webmcp/model-context'
import { registerTools } from '@/lib/webmcp/register'
import {
  getBriefTool,
  listRecentBriefingsTool,
  searchAnglesTool,
} from '@/lib/webmcp/tools/briefings'
import { getNewsjackOfferTool } from '@/lib/webmcp/tools/get-newsjack-offer'
import { saveIdeaTool } from '@/lib/webmcp/tools/save-idea'
import { startFreePlanTool } from '@/lib/webmcp/tools/start-free-plan'
import { useWebMCPTools } from '@/lib/webmcp/useWebMCPTools'

/**
 * True once the page has checked for `document.modelContext`. Everything else
 * in this file is gated on it, so a browser without WebMCP (every browser but
 * a Chrome in the origin trial or with the flag on) runs no auth lookup and
 * makes no request.
 */
function useHasModelContext(): boolean {
  const [supported, setSupported] = useState(false)
  useEffect(() => {
    setSupported(getModelContext() !== null)
  }, [])
  return supported
}

/**
 * Whether a person is signed in: `null` until the session has been read, so
 * the signed-out tools do not register and then unregister a moment later on
 * every signed-in page load.
 */
function useSignedIn(enabled: boolean): boolean | null {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)

  useEffect(() => {
    if (!enabled) return
    const supabase = createClient()
    let active = true

    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSignedIn(Boolean(data.session))
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session)))

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [enabled])

  return signedIn
}

/**
 * The hosted catalogue needs a round trip before it can register, so it has
 * its own effect rather than going through `useWebMCPTools`. The one signal
 * covers discovery, registration and every forwarded call.
 */
function useHostedOperations(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const context = getModelContext()
    if (!context) return

    const controller = new AbortController()
    const { signal } = controller

    listHostedOperations(fetch, signal)
      .then((operations) => {
        if (signal.aborted) return
        return registerTools(context, hostedOperationTools(fetch, operations), signal)
      })
      .catch((error) => {
        if (!signal.aborted) console.warn('[webmcp] hosted operations unavailable:', error)
      })

    return () => controller.abort()
  }, [enabled])
}

/**
 * Registers NewsJack's in-page tools with the browser's agent surface.
 *
 * Four groups, each tied to a signal that unregisters it on unmount:
 *
 * - For everyone: `get_newsjack_offer`, `list_recent_briefings`, `get_brief`,
 *   `search_angles`. Read-only; the two that carry story text say so with
 *   `untrustedContentHint`.
 * - Signed out: `start_free_plan`, which opens the free sign-up and is marked
 *   consequential so the browser can ask first.
 * - Signed in: `save_idea`, which writes a Post to the library and is marked
 *   consequential for the same reason.
 * - Signed in: the hosted Agent Operations catalogue, forwarded to `/api/mcp`
 *   with the session cookie.
 *
 * Page-specific tools (Stories, Roast) register from their own components.
 * No tool is exposed to another origin, and none publishes or sends anything.
 */
export function WebMCPProvider() {
  const router = useRouter()
  const supported = useHasModelContext()
  const signedIn = useSignedIn(supported)

  useWebMCPTools(
    () => [
      getNewsjackOfferTool(),
      listRecentBriefingsTool(fetch),
      getBriefTool(fetch, () => window.location.pathname),
      searchAnglesTool(fetch),
    ],
    supported
  )
  useWebMCPTools(
    () => [startFreePlanTool((path) => router.push(path))],
    supported && signedIn === false
  )
  useWebMCPTools(() => [saveIdeaTool(fetch)], supported && signedIn === true)
  useHostedOperations(supported && signedIn === true)

  return null
}
