import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getMcpLogs } from '@/lib/mcp/logger'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const searchParams = req.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const toolName = searchParams.get('toolName') || undefined
    const status = searchParams.get('status') || undefined

    const logs = await getMcpLogs({
      userId: user.id,
      limit,
      toolName,
      status,
    })

    return NextResponse.json({
      success: true,
      count: logs.length,
      logs,
    })
  } catch (err: any) {
    return NextResponse.json({ error: 'server_error', message: err.message }, { status: 500 })
  }
}
