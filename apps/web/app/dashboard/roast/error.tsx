'use client'

import { RouteError } from '@/components/RouteError'

export default function RoastError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load the roast"
      detail="No roast has been used from your daily allowance."
      reset={reset}
    />
  )
}
