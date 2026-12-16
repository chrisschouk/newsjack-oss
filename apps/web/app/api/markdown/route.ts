import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') || '/';

  let markdownContent = '';

  if (path === '/pricing') {
    markdownContent = `# NewsJack Pricing Plans

## Overview
NewsJack provides real-time music industry newsjacking, relevance scoring, and post generation for PRs, managers, and labels.

### Plans & Pricing
- **Free**: £0 / month - One jack a day on one industry, no card, no end date. Includes the newsjacking playbook and sample stories.
- **Pro Tier**: $49 / month - Real-time monitoring of top music publications, custom relevance scoring, unlimited draft generations.
- **Agency Tier**: $199 / month - Multi-user workspace, API access, custom RSS feeds, priority notification triggers.

### API & MCP Server Access
All paid tiers include full access to the NewsJack MCP Server and REST API (https://newsjack.cc/api).
`;
  } else if (path.startsWith('/briefings') || path.startsWith('/newsjacking')) {
    markdownContent = `# NewsJack Industry Briefings & Newsjacking Engine

## What is Newsjacking?
Newsjacking is the art and science of injecting your brand, artist, or music release into breaking news stories.

## Features
1. **Real-time Monitoring**: Continuously scans Billboard, Music Business Worldwide, Pitchfork, Variety, and Hypebot.
2. **Relevance Scoring**: Uses AI to score how relevant breaking news is to your specific artist roster or brand keywords.
3. **Instant Post Generation**: Generates high-impact posts tailored for X (Twitter), LinkedIn, and email newsletters.
4. **Editorial Roast**: Test draft posts against news context to make your copy sharper and more engaging.
`;
  } else {
    markdownContent = `# NewsJack — Real-Time Music Industry Newsjacking

> Monitor breaking music news, score relevance for your artist roster, generate ready-to-publish social posts, and roast draft copy in seconds.

---

## Key Capabilities

1. **Live Music News Feed**: Monitor breaking headlines across Billboard, Music Business Worldwide, Hypebot, Pitchfork, and TechCrunch.
2. **Smart Relevance Scoring**: Filter noise and focus on stories that match your target audience, music genres, or client priorities.
3. **AI Post Generation**: Instantly draft tailored content for X (Twitter), LinkedIn, and Newsletters in the NewsJack voice.
4. **Editorial Roast Engine**: Submit draft copy to receive a blunt critique and high-converting rewrites grounded in real-time news trends.

---

## Developer & Agent Resources

- **API Catalog**: https://newsjack.cc/.well-known/api-catalog
- **OpenAPI Spec**: https://newsjack.cc/api/openapi.json
- **MCP Server Card**: https://newsjack.cc/.well-known/mcp/server-card.json
- **Agent Discovery Index**: https://newsjack.cc/.well-known/agent-skills/index.json
- **Authentication**: https://newsjack.cc/auth.md
- **Health Check**: https://newsjack.cc/api/health

---

## Quick Start for AI Agents

Run the NewsJack MCP Server via stdio or CLI:
\`\`\`bash
npx newsjack-mcp mcp
\`\`\`

Or call the REST API:
\`\`\`bash
curl -H "Authorization: Bearer $NEWSJACK_API_KEY" https://newsjack.cc/api/engine/scan
\`\`\`
`;
  }

  // Estimate tokens (~1 token per 4 chars)
  const tokenCount = Math.ceil(markdownContent.length / 4);

  return new NextResponse(markdownContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'x-markdown-tokens': tokenCount.toString(),
      'Vary': 'Accept',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
