import { NextResponse } from 'next/server'
import { generateAllToolDocs } from '@/lib/mcp/documentation'

export const dynamic = 'force-dynamic'

export async function GET() {
  const docs = generateAllToolDocs()
  return NextResponse.json(
    {
      title: 'NewsJack MCP Server Documentation',
      version: '0.2.0',
      protocolVersion: '2024-11-05',
      endpoint: 'https://newsjack.cc/api/mcp',
      tool_count: docs.length,
      tools: docs,
    },
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    }
  )
}
