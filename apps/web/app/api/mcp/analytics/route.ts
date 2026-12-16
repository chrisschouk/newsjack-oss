import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getMcpAnalytics } from '@/lib/mcp/logger'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const analytics = await getMcpAnalytics(user.id)

    return NextResponse.json({
      success: true,
      analytics,
    })
  } catch (err: any) {
    return NextResponse.json({ error: 'server_error', message: err.message }, { status: 500 })
  }
}
