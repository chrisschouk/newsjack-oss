import { NextResponse } from 'next/server';

export async function GET() {
  const index = {
    $schema: 'https://agentskills.io/schemas/v0.2.0/index.json',
    skills: [
      {
        name: 'newsjack-stories',
        type: 'api',
        description: 'Fetch and monitor real-time music industry news stories with AI relevance scoring.',
        url: 'https://newsjack.cc/api/openapi.json',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
      {
        name: 'newsjack-generator',
        type: 'api',
        description: 'Draft ready-to-post social content for Twitter, LinkedIn, and email newsletters.',
        url: 'https://newsjack.cc/api/openapi.json',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
      {
        name: 'newsjack-roaster',
        type: 'api',
        description: 'Critique and rewrite draft posts based on live news cycle trends.',
        url: 'https://newsjack.cc/api/openapi.json',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
    ],
  };

  return NextResponse.json(index, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
