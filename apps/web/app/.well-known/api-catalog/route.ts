import { NextResponse } from 'next/server';

export async function GET() {
  const linkset = {
    linkset: [
      {
        anchor: 'https://newsjack.cc/api',
        'service-desc': [
          {
            href: 'https://newsjack.cc/api/openapi.json',
            type: 'application/openapi+json',
          },
        ],
        'service-doc': [
          {
            href: 'https://newsjack.cc/auth.md',
            type: 'text/markdown',
          },
        ],
        status: [
          {
            href: 'https://newsjack.cc/api/health',
            type: 'application/json',
          },
        ],
      },
    ],
  };

  return new NextResponse(JSON.stringify(linkset, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/linkset+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
