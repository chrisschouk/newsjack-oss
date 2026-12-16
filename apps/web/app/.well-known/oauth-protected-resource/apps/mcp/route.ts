/**
 * Protected resource metadata for the app surface, scoped to its path.
 *
 * RFC 9728 lets a resource identifier carry a path and publishes its metadata
 * at `/.well-known/oauth-protected-resource/<path>`. That matters here because
 * the `resource` value a client sends must equal the MCP server URL it is
 * actually calling, and the app surface lives at /apps/mcp while the documented
 * API lives at /api/mcp.
 *
 * The root document keeps declaring https://newsjack.cc/api so nothing changes
 * for existing API clients. This one declares the app surface, so a host
 * connecting to /apps/mcp finds metadata that matches the endpoint it holds.
 *
 * Safe to diverge because nothing in this service currently validates the token
 * audience or reads the `resource` parameter: authentication is resolved from
 * the token prefix in lib/mcp/auth.ts. When audience validation is added, both
 * documents will already be correct.
 */

import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const APP_RESOURCE = 'https://newsjack.cc/apps/mcp'

export async function GET() {
  const metadata = {
    resource: APP_RESOURCE,
    authorization_servers: ['https://newsjack.cc'],
    scopes_supported: [
      'read:stories',
      'generate:posts',
      'roast:posts',
      'manage:sources',
      'manage:schedule',
      'read:voice',
      'manage:voice',
    ],
    bearer_methods_supported: ['header'],
    resource_documentation: 'https://newsjack.cc/docs/mcp',
  }

  return NextResponse.json(metadata, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
