'use client'

import { RouteError } from '@/components/RouteError'

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load your settings"
      detail="Nothing has changed. Your industries, focus and voice are exactly as you left them."
      reset={reset}
    />
  )
}
