import { isProductionRuntime, sentryDsn, sharedSentryOptions } from './lib/sentry-config'

type SentrySdk = Pick<typeof import('@sentry/nextjs'), 'init' | 'captureRouterTransitionStart'>

// Runs once in the browser, before the app hydrates. In the client bundle only
// NEXT_PUBLIC_SENTRY_DSN and NODE_ENV exist, so a development build or a
// deployment without the public DSN never starts the SDK.
//
// The SDK is about 430KB of script, so it is fetched with a dynamic import
// inside the DSN check rather than imported at the top. Without a DSN it is
// never downloaded. With one, it loads alongside hydration instead of sitting
// in the shared chunk every page parses first. The cost is that an error thrown
// before the chunk arrives is not reported.
let sentry: SentrySdk | undefined

const dsn = sentryDsn()

if (dsn && isProductionRuntime()) {
  // A dynamic import keeps the whole package unless told which exports are
  // used, which made this chunk larger than the static import it replaced.
  void import(/* webpackExports: ["init", "captureRouterTransitionStart"] */ '@sentry/nextjs').then(
    (Sentry) => {
      Sentry.init({
        ...sharedSentryOptions(dsn),
        // Browser extensions throw inside pages they did not write. Their stacks
        // point at code this repo cannot fix, so they are dropped at the source.
        denyUrls: [/extensions\//, /^chrome-extension:\/\//, /^moz-extension:\/\//],
        // No session replay. The replay integration is a large share of the
        // Sentry client bundle. Error events plus 10% tracing are the parts that
        // get read.
        integrations: [],
      })
      sentry = Sentry
    }
  )
}

export function onRouterTransitionStart(
  ...args: Parameters<SentrySdk['captureRouterTransitionStart']>
): void {
  sentry?.captureRouterTransitionStart(...args)
}
