/**
 * Server-side PostHog tracking.
 *
 * Use for events that fire in API routes, webhooks or server components where
 * the browser client is not available. Payment webhooks are the main case:
 * Stripe hits the endpoint directly, so there is no session to capture from.
 */

import { PostHog } from 'posthog-node'

let posthogServer: PostHog | null = null

async function getPostHogServer(): Promise<PostHog | null> {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return null

  posthogServer ??= new PostHog(process.env.NEXT_PUBLIC_POSTHOG_KEY, {
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
    flushAt: 1,
    flushInterval: 0,
  })

  return posthogServer
}

/**
 * Capture a server-side event. Safe to call when PostHog is not configured.
 * Always pass a distinct user ID if available (e.g. from Stripe metadata).
 */
export async function trackServer(
  distinctId: string,
  event: string,
  properties?: Record<string, unknown>
): Promise<void> {
  const client = await getPostHogServer()
  if (!client) return

  try {
    client.capture({
      distinctId,
      event,
      properties,
    })
  } catch (error) {
    console.error('[analytics-server] Failed to capture event:', error)
  }
}

/**
 * Flush pending events before a serverless function terminates. Call this at
 * the end of webhook handlers to ensure the event reaches PostHog before the
 * process exits.
 */
export async function flushServer(): Promise<void> {
  const client = await getPostHogServer()
  if (!client) return

  try {
    await client.shutdown()
  } catch (error) {
    console.error('[analytics-server] Failed to flush events:', error)
  } finally {
    // A shut-down client drops later captures, and a warm serverless instance
    // reuses this module, so the next request must build a fresh one.
    posthogServer = null
  }
}
