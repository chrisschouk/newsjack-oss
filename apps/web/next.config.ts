import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'
import fs from 'fs'
import path from 'path'

// Prevent parent/shell environment pollution (e.g. from TAP) from overriding local newsjack env
const envLocalPath = path.join(__dirname, '.env.local')
if (fs.existsSync(envLocalPath)) {
  const envContent = fs.readFileSync(envLocalPath, 'utf8')
  envContent.split('\n').forEach((line) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/)
    if (match) {
      const key = match[1]
      let value = (match[2] || '').trim()
      value = value.replace(/\\n/g, '').trim()
      while (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1).trim()
      }
      if (value) {
        process.env[key] = value
      }
    }
  })
}

// WebMCP (document.modelContext) is behind a Chrome origin trial. Chrome turns
// it on for visitors only when the response carries the trial token for this
// origin, so the token is an env var and the header exists only when it is set.
// No token, no header: a visitor's Chrome then behaves exactly as before, and
// the tools reach only a developer with chrome://flags/#enable-webmcp-testing.
// Register at https://developer.chrome.com/origintrials for https://newsjack.cc,
// set WEBMCP_ORIGIN_TRIAL_TOKEN in Vercel, and redeploy: headers() runs at
// build time, so a token added afterwards is not sent until the next build.
// `pnpm check webmcp-origin-trial` reads the live header back and decodes it.
const webmcpOriginTrialToken = process.env.WEBMCP_ORIGIN_TRIAL_TOKEN?.trim()
const webmcpHeaders = webmcpOriginTrialToken
  ? [{ key: 'Origin-Trial', value: webmcpOriginTrialToken }]
  : []

// Self-hosting (self-host/README.md). The Docker image is built with
// NEWSJACK_SELF_HOST=1, which turns on two things the Vercel build never needs:
// a standalone server bundle, and a proxy that serves Supabase Auth and
// PostgREST under this app's own origin (/auth/v1 and /rest/v1). With the proxy,
// NEXT_PUBLIC_SUPABASE_URL is simply the site address, so the browser and the
// server both reach the database through the one port the app exposes.
const selfHost = process.env.NEWSJACK_SELF_HOST === '1'
const selfHostAuthUrl = process.env.SELF_HOST_AUTH_URL || 'http://auth:9999'
const selfHostRestUrl = process.env.SELF_HOST_REST_URL || 'http://rest:3000'
const selfHostRewrites = selfHost
  ? [
      { source: '/auth/v1/:path*', destination: `${selfHostAuthUrl}/:path*` },
      { source: '/rest/v1/:path*', destination: `${selfHostRestUrl}/:path*` },
    ]
  : []

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(selfHost
    ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../..') }
    : {}),
  transpilePackages: ['@totalaudiopromo/ui'],
  // Required for PostHog trailing-slash API requests through /ingest (SpotCheck/TAP pattern).
  skipTrailingSlashRedirect: true,
  // Render metadata into <head> for every crawler, not only the ones on Next's
  // default list. Next 15 streams <title>, description and canonical into the
  // body for clients it believes run JavaScript, and Googlebot is one of them:
  // on 8 Nov 2026 a Googlebot fetch of /alternatives found no title, no
  // description and no canonical in the head. The default list plus the search
  // and answer-engine crawlers that matter here.
  htmlLimitedBots:
    /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|ClaudeBot|Claude-SearchBot|Claude-User|Amazonbot|DuckAssistBot|YandexBot/i,
  async redirects() {
    return [
      // /agent rendered the /mcp page under a second URL with a canonical
      // pointing back at /mcp. One URL per page: redirect instead.
      { source: '/agent', destination: '/mcp', permanent: true },
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'www.newsjack.cc',
          },
        ],
        destination: 'https://newsjack.cc/:path*',
        permanent: true,
      },
    ]
  },
  async rewrites() {
    // Proxy PostHog through /ingest to avoid ad-blocker drops (match SpotCheck/TAP).
    const afterFiles = [
      {
        source: '/ingest/static/:path*',
        destination: 'https://eu-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/ingest/array/:path*',
        destination: 'https://eu-assets.i.posthog.com/array/:path*',
      },
      {
        source: '/ingest/:path*',
        destination: 'https://eu.i.posthog.com/:path*',
      },
    ]
    return { beforeFiles: selfHostRewrites, afterFiles, fallback: [] }
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // WebMCP is only available in origin-isolated documents. Chrome
          // already keys agent clusters by origin unless a page opts out with
          // `?0`; saying `?1` makes the requirement explicit and stable.
          { key: 'Origin-Agent-Cluster', value: '?1' },
          ...webmcpHeaders,
          {
            key: 'Link',
            value:
              '</.well-known/api-catalog>; rel="api-catalog", </docs/api>; rel="service-doc", </auth.md>; rel="describedby", </.well-known/agent-skills/index.json>; rel="service-desc", </.well-known/mcp/server-card.json>; rel="service-doc", </.well-known/ai-plugin.json>; rel="ai-plugin", </llms-full.txt>; rel="llms-full", </.well-known/security.txt>; rel="security-policy"',
          },
        ],
      },
    ]
  },
}

// Uploading source maps needs a Sentry auth token and a project to upload to.
// A local build, a CI build and a fork all lack the token, so the upload is
// switched off rather than attempted: the Sentry plugin then stays quiet and
// the build behaves exactly as it did before Sentry was added. Set
// SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT in Vercel to turn readable
// stack traces on.
const uploadSourceMaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
)

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !uploadSourceMaps,
  widenClientFileUpload: true,
  sourcemaps: { disable: !uploadSourceMaps },
  // Drop the SDK's own debug logging from the client bundle. Nothing reads it
  // in production and it is dead weight on every page.
  webpack: { treeshake: { removeDebugLogging: true } },
  telemetry: false,
})
