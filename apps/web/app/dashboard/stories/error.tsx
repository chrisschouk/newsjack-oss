'use client'

import { RouteError } from '@/components/RouteError'

export default function StoriesError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load your stories"
      detail="Your story feed is safe. This is the page failing to read it, and the scan is still running in the background."
      reset={reset}
    />
  )
}
