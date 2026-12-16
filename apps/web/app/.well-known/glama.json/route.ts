import { NextResponse } from 'next/server'

// Glama connector ownership claim. Glama re-checks this file, so it must stay published.
export function GET() {
  return NextResponse.json(
    {
      $schema: 'https://glama.ai/mcp/schemas/connector.json',
      claim: 'glama_claim_UuBWR7Qllsxh8PeN3Ehe5hYiheYO0RWv',
    },
    { headers: { 'Cache-Control': 'public, max-age=3600' } }
  )
}
