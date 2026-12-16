import { isProductionRuntime, redactRequestPath } from './lib/sentry-config'

/**
 * Next.js calls this once per runtime as the server starts. Each Sentry config
 * is imported lazily so the edge bundle never pulls in the Node one.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}

/** Errors Next.js throws as control flow, which are not faults. */
const CONTROL_FLOW_DIGESTS = new Set(['NEXT_NOT_FOUND', 'NEXT_REDIRECT'])

function isClientStatus(status: number | undefined): boolean {
  return typeof status === 'number' && status >= 400 && status < 500
}

/**
 * Report server errors to Sentry.
 *
 * Three things are filtered out before anything is sent. Non-production
 * deployments, because a preview build sharing an issue stream with production
 * makes the stream useless. Next's own control-flow throws, which are how
 * `notFound()` and `redirect()` work. And 4xx responses, which are a signed-out
 * visitor or a row a policy refused, not a fault anyone can fix.
 */
export const onRequestError = async (
  error: { digest?: string } & Error,
  request: { path: string; method: string },
  context: {
    routerKind: string
    routePath: string
    revalidateReason?: string
    responseStatusCode?: number
  }
) => {
  if (!isProductionRuntime()) return
  if (error?.digest && CONTROL_FLOW_DIGESTS.has(error.digest)) return
  if (isClientStatus(context.responseStatusCode)) return

  const Sentry = await import('@sentry/nextjs')
  Sentry.captureException(error, {
    extra: {
      request_path: redactRequestPath(request.path),
      request_method: request.method,
      router_kind: context.routerKind,
      route_path: context.routePath,
    },
  })
}
