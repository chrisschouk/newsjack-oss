'use client'

import { Suspense, useEffect, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { loadAnalytics, trackPageview } from '@/lib/analytics'
import { onConsentGranted } from '@/lib/consent'

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY

function PostHogPageView() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!pathname) return

    let url = window.origin + pathname
    const search = searchParams?.toString()
    if (search) {
      url += `?${search}`
    }

    trackPageview(url)
  }, [pathname, searchParams])

  return null
}

export default function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Analytics writes a cookie, so posthog-js is not even downloaded until the
    // visitor accepts non-essential storage. A rejection means it never loads,
    // and a later accept loads it then. The host guard in lib/analytics still
    // applies on top.
    return onConsentGranted(() => {
      void loadAnalytics()
    })
  }, [])

  if (!POSTHOG_KEY) {
    return <>{children}</>
  }

  return (
    <>
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </>
  )
}
