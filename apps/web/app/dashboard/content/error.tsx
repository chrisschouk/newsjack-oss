'use client'

import { RouteError } from '@/components/RouteError'

export default function ContentError({ reset }: { error: Error; reset: () => void }) {
  return (
    <RouteError
      title="Couldn't load your content"
      detail="Every post you have written is safe. This is the library failing to read them, not the posts going missing."
      reset={reset}
    />
  )
}
