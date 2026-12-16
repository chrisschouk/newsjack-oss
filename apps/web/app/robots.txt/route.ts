import { NextResponse } from 'next/server';

export async function GET() {
  const content = `User-agent: *
Allow: /
Disallow: /api/
Disallow: /dashboard/
Disallow: /welcome
Disallow: /auth/

Content-Signal: ai-train=no, search=yes, ai-input=yes

Sitemap: https://newsjack.cc/sitemap.xml
`;

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
    },
  });
}
