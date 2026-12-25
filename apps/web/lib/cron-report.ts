import { isProductionRuntime } from '@/lib/sentry-config'

/**
 * Report a cron failure the route handled itself.
 *
 * instrumentation.ts only sees errors a route throws. The briefing crons catch
 * theirs and answer with JSON that nobody reads, so a morning without an email
 * left no trace outside the function log.
 */
export async function reportCronFailure(job: string, error: unknown): Promise<void> {
  console.error(`[${job}]`, error)
  if (!isProductionRuntime()) return
  try {
    const Sentry = await import('@sentry/nextjs')
    Sentry.captureException(error, { tags: { cron: job } })
    await Sentry.flush(2_000)
  } catch (reportError) {
    console.error(`[${job}] could not report the failure`, reportError)
  }
}
