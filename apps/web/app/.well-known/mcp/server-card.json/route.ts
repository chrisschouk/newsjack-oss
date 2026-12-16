import { NextResponse } from 'next/server'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'

export const dynamic = 'force-dynamic'

export async function GET() {
  const card = {
    $schema: 'https://modelcontextprotocol.io/schemas/server-card.json',
    serverInfo: {
      name: 'newsjack',
      version: '0.2.0',
      description:
        'Owner-scoped Story, Jack and Post operations backed by the hosted NewsJack service.',
    },
    transport: {
      type: 'http-jsonrpc',
      url: 'https://newsjack.cc/api/mcp',
    },
    transports: [
      {
        type: 'http-jsonrpc',
        url: 'https://newsjack.cc/api/mcp',
      },
      {
        type: 'stdio',
        command: 'npx',
        args: ['newsjack-mcp', 'mcp'],
      },
    ],
    capabilities: {
      tools: true,
    },
    tools: MCP_TOOLS.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      annotations: tool.annotations,
    })),
  }

  return NextResponse.json(card, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
