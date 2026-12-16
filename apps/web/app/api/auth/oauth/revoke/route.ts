import { NextRequest, NextResponse } from 'next/server';
import { revokeToken } from '@/lib/mcp/oauth-service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    let token = '';
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const formData = await req.formData();
      token = formData.get('token')?.toString() || '';
    } else {
      const body = await req.json().catch(() => ({}));
      token = body.token || '';
    }

    if (token) {
      await revokeToken(token);
    }

    // RFC 7009: Successful revocation returns 200 OK
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: 'server_error', message: err.message }, { status: 500 });
  }
}
