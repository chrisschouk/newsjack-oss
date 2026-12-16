import { NextRequest, NextResponse } from 'next/server'
import { executeMcpRequest } from '@/lib/mcp/executor'
import { authenticateMcpRequest } from '@/lib/mcp/auth'
import { JsonRpcRequest } from '@/lib/mcp/types'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'

export const dynamic = 'force-dynamic'

/**
 * Handle POST /api/mcp
 * Standard JSON-RPC 2.0 endpoint for MCP clients.
 */
export async function POST(req: NextRequest) {
  try {
    const authContext = await authenticateMcpRequest(req.headers)

    let body: JsonRpcRequest
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error: Invalid JSON payload' },
        },
        { status: 400 }
      )
    }

    // Require auth for tools/call (except get_service_health)
    if (body.method === 'tools/call') {
      const toolName = body.params?.name
      if (toolName !== 'get_service_health' && !authContext) {
        return NextResponse.json(
          {
            jsonrpc: '2.0',
            id: body.id,
            error: {
              code: -32001,
              message:
                'Unauthorized: Missing or invalid API key / OAuth Bearer token. Include Authorization: Bearer nj_ak_* or OAuth access token.',
            },
          },
          { status: 401 }
        )
      }
    }

    const response = await executeMcpRequest(body, authContext)
    return NextResponse.json(response, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-MCP-Server': 'newsjack-mcp/0.2.0',
      },
    })
  } catch (err: any) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: `Internal server error: ${err.message}` },
      },
      { status: 500 }
    )
  }
}

/**
 * Handle GET /api/mcp
 * Returns server info and list of available tools.
 */
export async function GET() {
  return NextResponse.json({
    name: 'newsjack-mcp',
    version: '0.2.0',
    description: 'NewsJack Model Context Protocol Server API',
    endpoint: 'https://newsjack.cc/api/mcp',
    auth_methods: ['oauth2', 'bearer_api_key'],
    tools_count: MCP_TOOLS.length,
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      category: t.category,
      description: t.description,
      annotations: t.annotations,
    })),
  })
}
