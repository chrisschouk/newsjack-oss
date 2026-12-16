import { buildLlmsTxt } from '@/lib/llms-txt'
import { getPublicStats } from '@/lib/public-stats'
import { MCP_TOOLS } from '@/lib/mcp/tools-registry'

export const revalidate = 3600

export async function GET() {
  const body = buildLlmsTxt(await getPublicStats(), MCP_TOOLS.length)
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
