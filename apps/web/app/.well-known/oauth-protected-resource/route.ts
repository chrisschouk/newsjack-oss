import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const metadata = {
    resource: 'https://newsjack.cc/api',
    authorization_servers: ['https://newsjack.cc'],
    scopes_supported: [
      'read:stories',
      'generate:posts',
      'roast:posts',
      'manage:sources',
      'manage:schedule',
      'read:voice',
      'manage:voice',
    ],
    bearer_methods_supported: ['header'],
    resource_documentation: 'https://newsjack.cc/docs/mcp',
  };

  return NextResponse.json(metadata, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
