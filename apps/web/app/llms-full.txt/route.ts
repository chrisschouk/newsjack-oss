import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  const candidates = [
    path.join(process.cwd(), 'apps', 'web', 'public', 'llms-full.txt'),
    path.join(process.cwd(), 'public', 'llms-full.txt'),
  ];

  let content = '';
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      content = fs.readFileSync(p, 'utf8');
      break;
    }
  }

  if (!content) {
    content = '# NewsJack LLM Full Spec\n\nFull specification available at https://newsjack.cc/auth.md';
  }

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
