import * as Sentry from '@sentry/nextjs'

import { isProductionRuntime, sentryDsn, sharedSentryOptions } from './lib/sentry-config'

// Loaded by instrumentation.ts when the Node runtime starts. No DSN, or not a
// production deployment, means the SDK never initialises and nothing is sent.
const dsn = sentryDsn()

if (dsn && isProductionRuntime()) {
  Sentry.init(sharedSentryOptions(dsn))
}
