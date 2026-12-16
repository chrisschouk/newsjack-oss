'use client'

import { useEffect, useRef } from 'react'
import { getModelContext, type ModelContextTool } from './model-context'
import { registerTools } from './register'

/**
 * Register tools for the lifetime of a component.
 *
 * `build` runs once each time `enabled` becomes true, and the tools stay
 * registered until it turns false or the component unmounts, when the
 * controller aborts and Chrome drops them. It is deliberately not re-run on
 * every render: until Chrome 153 an abort also cancels in-flight executions,
 * so re-registering on each state change would cut off an agent mid-call.
 *
 * The consequence is that an `execute` closure must read live page state
 * through a ref rather than a captured value. `useLiveRef` below is that ref.
 */
export function useWebMCPTools(build: () => readonly ModelContextTool[], enabled = true): void {
  const buildRef = useRef(build)
  buildRef.current = build

  useEffect(() => {
    if (!enabled) return
    const context = getModelContext()
    if (!context) return

    const controller = new AbortController()
    void registerTools(context, buildRef.current(), controller.signal)
    return () => controller.abort()
  }, [enabled])
}

/** The latest value of something, readable from a closure built earlier. */
export function useLiveRef<T>(value: T): { readonly current: T } {
  const ref = useRef(value)
  ref.current = value
  return ref
}
