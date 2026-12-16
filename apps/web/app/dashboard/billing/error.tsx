'use client'

import { RouteError } from '@/components/RouteError'

export default function BillingError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load your plan"
      detail="Your subscription is unchanged and nothing has been charged."
      reset={reset}
    />
  )
}
