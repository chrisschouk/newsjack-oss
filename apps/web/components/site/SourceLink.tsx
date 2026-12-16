'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'
import { withSource } from '@/lib/answer-engine'
import { track, type NewsjackEvent } from '@/lib/analytics'
import { useAnswerEngineArrival } from './useAnswerEngineArrival'

type Props = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: string
  event?: NewsjackEvent
  eventProps?: Record<string, unknown>
}

/**
 * An in-site link that keeps the answer-engine source on the URL (`src=`) and
 * optionally records a click, so the next page can attribute its own events.
 */
export function SourceLink({ href, event, eventProps, onClick, ...rest }: Props) {
  const arrival = useAnswerEngineArrival()
  return (
    <Link
      {...rest}
      href={withSource(href, arrival?.engine)}
      onClick={(clickEvent) => {
        if (event) track(event, { ...eventProps, answer_engine: arrival?.engine ?? null })
        onClick?.(clickEvent)
      }}
    />
  )
}
