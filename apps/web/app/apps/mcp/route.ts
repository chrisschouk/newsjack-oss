/**
 * /apps/mcp — the ChatGPT app surface for NewsJack.
 *
 * Served by this app, not by a separate service, so the endpoint is
 * first-party. Everything it does is composed from the modules that already
 * power /api/mcp: the same tool registry, the same executor, the same auth.
 * The only additions are the widget resources, the tool decorations a host
 * needs to render a card, and the OAuth challenge.
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateMcpRequest } from '@/lib/mcp/auth'
import { executeMcpRequest } from '@/lib/mcp/executor'
import type { JsonRpcRequest, McpAuthContext } from '@/lib/mcp/types'
import type { AppRpcRequest, AppTool, AppToolResult } from '@/lib/mcp-apps/app'
import { authChallenge, handleAppRpc, listWidgetResources } from '@/lib/mcp-apps/app'
import { APP_SERVER_NAME, APP_SERVER_VERSION, PRIVACY_URL, TERMS_URL } from '@/lib/mcp-apps/config'

export const dynamic = 'force-dynamic'

/** Tools that answer without an account. Mirrors /api/mcp. */
const PUBLIC_TOOLS = new Set(['get_service_health'])

const RESPONSE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-MCP-Server': `${APP_SERVER_NAME}/${APP_SERVER_VERSION}`,
}

/**
 * Take the tool list from the product's own executor rather than rebuilding
 * input schemas here, so a registry change cannot leave the app surface
 * advertising a stale shape.
 */
async function listTools(): Promise<AppTool[]> {
  const response = await executeMcpRequest(
    { jsonrpc: '2.0', id: 'apps-tools-list', method: 'tools/list' },
    null
  )
  const result = response.result as { tools?: unknown[] } | undefined
  return (result?.tools ?? []) as AppTool[]
}

function makeCallTool(context: McpAuthContext | null) {
  return async (name: string, args: Record<string, unknown>): Promise<AppToolResult> => {
    const response = await executeMcpRequest(
      {
        jsonrpc: '2.0',
        id: 'apps-tool-call',
        method: 'tools/call',
        params: { name, arguments: args },
      },
      context
    )
    if (response.error) {
      throw { code: response.error.code, message: response.error.message }
    }
    return (response.result ?? {}) as AppToolResult
  }
}

function parseErrorMessage(body: unknown) {
  return {
    jsonrpc: '2.0' as const,
    id: null,
    error: { code: -32700, message: 'Parse error: Invalid JSON payload', data: { body } },
  }
}

export async function GET() {
  return NextResponse.json(
    {
      server: APP_SERVER_NAME,
      version: APP_SERVER_VERSION,
      status: 'healthy',
      endpoint: 'https://newsjack.cc/apps/mcp',
      resources: listWidgetResources().resources.length,
      documentation: 'https://newsjack.cc/agents',
      privacy: PRIVACY_URL,
      terms: TERMS_URL,
    },
    { status: 200, headers: RESPONSE_HEADERS }
  )
}

export async function POST(req: NextRequest) {
  let body: JsonRpcRequest
  try {
    body = (await req.json()) as JsonRpcRequest
  } catch {
    return NextResponse.json(parseErrorMessage(null), { status: 400, headers: RESPONSE_HEADERS })
  }

  const context = await authenticateMcpRequest(req.headers)

  if (body.method === 'tools/call') {
    const name = body.params?.name
    if (typeof name === 'string' && !PUBLIC_TOOLS.has(name) && !context) {
      const challenge = authChallenge('Connect your NewsJack account to use this tool.')
      // Both halves: the header for a host reading HTTP, and the same challenge
      // inside the error data for a host reading the JSON-RPC error.
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: body.id ?? null,
          error: {
            code: -32001,
            message:
              'Unauthorized: Missing or invalid API key / OAuth Bearer token. Include Authorization: Bearer *** or connect your NewsJack account.',
            data: { _meta: { 'mcp/www_authenticate': [challenge] } },
          },
        },
        { status: 401, headers: { ...RESPONSE_HEADERS, 'WWW-Authenticate': challenge } }
      )
    }
  }

  const response = await handleAppRpc(body as AppRpcRequest, {
    listTools,
    callTool: makeCallTool(context),
  })

  if (!response) {
    return new NextResponse(null, { status: 204 })
  }

  return NextResponse.json(response, { status: 200, headers: RESPONSE_HEADERS })
}
