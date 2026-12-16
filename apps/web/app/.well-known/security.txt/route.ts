import { NextResponse } from 'next/server';

export async function GET() {
  const securityTxt = `Contact: mailto:security@newsjack.cc
Expires: 2027-12-31T23:59:59.000Z
Preferred-Languages: en
Canonical: https://newsjack.cc/.well-known/security.txt
Policy: https://newsjack.cc/privacy
Hiring: https://newsjack.cc/contact
`;

  return new NextResponse(securityTxt, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
