import * as Sentry from '@sentry/nextjs'

import { isProductionRuntime, sentryDsn, sharedSentryOptions } from './lib/sentry-config'

// Loaded by instrumentation.ts when the edge runtime starts, which is where
// middleware.ts runs. Same gate as the server: a DSN and a production deploy.
const dsn = sentryDsn()

if (dsn && isProductionRuntime()) {
  Sentry.init(sharedSentryOptions(dsn))
}
