import { NextResponse } from 'next/server'
import { zodToJsonSchema } from '@/lib/mcp/executor'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'

/**
 * Discovery document for the HTTP surfaces that actually exist.
 *
 * Agent operations are described from the same definitions used by /api/mcp,
 * so this document cannot turn a read into a global scan or drift onto a
 * request shape that the handler rejects.
 */
export async function GET() {
  const operations = MCP_TOOLS.map((tool) => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    requiredScopes: tool.requiredScopes,
    inputSchema: zodToJsonSchema(tool.inputSchema),
    annotations: tool.annotations,
  }))

  const spec = {
    openapi: '3.0.3',
    info: {
      title: 'NewsJack Agent Operations API',
      version: '0.2.0',
      description: 'Owner-scoped music-industry Story, Jack and Post operations over MCP JSON-RPC.',
    },
    servers: [{ url: 'https://newsjack.cc/api', description: 'Production API' }],
    paths: {
      '/mcp': {
        post: {
          summary: 'Invoke or discover hosted Agent Operations',
          operationId: 'mcpJsonRpc',
          security: [{ ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['jsonrpc', 'method'],
                  properties: {
                    jsonrpc: { type: 'string', enum: ['2.0'] },
                    id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] },
                    method: {
                      type: 'string',
                      enum: ['initialize', 'ping', 'tools/list', 'tools/call'],
                    },
                    params: {
                      type: 'object',
                      description:
                        'For tools/call, provide name and arguments matching x-agent-operations.',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'MCP JSON-RPC result or domain error result' },
            '401': { description: 'Authentication required for protected operations' },
          },
        },
      },
      '/health': {
        get: {
          summary: 'Application liveness',
          operationId: 'getApplicationHealth',
          responses: { '200': { description: 'Application process is serving requests' } },
        },
      },
      '/health/ai': {
        get: {
          summary: 'Last observed model-chain health',
          operationId: 'getObservedAiHealth',
          responses: {
            '200': { description: 'Recent model-chain observation' },
            '503': { description: 'The chain is down or its last observation is stale' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'NewsJack API key (nj_ak_*) or OAuth access token.',
        },
      },
    },
    'x-agent-operations': operations,
  }

  return NextResponse.json(spec, {
    status: 200,
    headers: {
      'Content-Type': 'application/openapi+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
