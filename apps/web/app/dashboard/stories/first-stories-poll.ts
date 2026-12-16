/**
 * Re-read an empty feed on a short timer, for a bounded window.
 *
 * A new account's first scan is often still running when it reaches this
 * page, and the next cron pass can be five minutes away. Polling the stories
 * table is a cheap read, and the window ends so an account on a genuinely
 * quiet feed does not query for ever.
 */

export const FIRST_STORIES_POLL_MS = 20_000
export const FIRST_STORIES_WINDOW_MS = 180_000

/** Starts polling; the returned function stops it. `onEnd` fires once if the window runs out. */
export function pollForFirstStories(reload: () => Promise<void>, onEnd: () => void): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  const deadline = Date.now() + FIRST_STORIES_WINDOW_MS

  const tick = async () => {
    await reload().catch(() => undefined)
    if (stopped) return
    if (Date.now() + FIRST_STORIES_POLL_MS > deadline) return onEnd()
    timer = setTimeout(tick, FIRST_STORIES_POLL_MS)
  }

  timer = setTimeout(tick, FIRST_STORIES_POLL_MS)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
