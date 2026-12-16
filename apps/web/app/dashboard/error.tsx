'use client'

import { RouteError } from '@/components/RouteError'

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load your dashboard"
      detail="Your stories and posts are safe. This is the page failing to read them, not the data going missing."
      reset={reset}
    />
  )
}
