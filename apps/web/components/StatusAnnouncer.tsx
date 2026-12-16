'use client'

/**
 * A visually-hidden live region for announcing what just happened.
 *
 * The app has plenty of visual feedback and, until now, no announced feedback
 * at all — a screen-reader user pressing Generate got silence, then a page that
 * had quietly grown a post somewhere below the button. Kept deliberately small
 * rather than pulling in a toast library: the artefacts these screens produce
 * are persistent, so a transient popup would be the wrong shape anyway.
 */
export function StatusAnnouncer({ message }: { message: string }) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {message}
    </p>
  )
}
