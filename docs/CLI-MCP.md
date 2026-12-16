# NewsJack in your terminal, in Claude, and via API

NewsJack exposes 21 owner-scoped operations to terminals, agent harnesses and the TypeScript SDK. The hosted `/api/mcp` endpoint is the authority; the browser, SDK and stdio server are adapters to it.

**What you can do:**

- See the scored music industry stories in your feed, best matches first
- Open any story in full with category and community heat indicators
- Create Jacks for X, LinkedIn, Threads or newsletters and save them as draft Posts
- Roast drafts with blunt editorial critiques against the live 72-hour news cycle
- Schedule a Post so it becomes ready for human approval at the chosen time
- Programmatically invoke every Agent Operation via `@totalaudiopromo/newsjack-sdk`

---

## 1. Quick Start with MCP

### Claude Code

NewsJack ships project-level `.mcp.json` support. In your project, run:

```bash
claude mcp add newsjack -- npx -y newsjack-mcp mcp
```

### Claude Desktop

Add this entry to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "newsjack": {
      "command": "npx",
      "args": ["-y", "newsjack-mcp", "mcp"],
      "env": {
        "NEWSJACK_API_KEY": "nj_ak_your_key_here"
      }
    }
  }
}
```

Then simply ask in chat:
- *"List top newsjack stories on music streaming"*
- *"Draft a LinkedIn post for story X with spicy conviction"*
- *"Roast this tweet draft against the current news cycle"*

---

## 2. CLI Usage (`newsjack-mcp`)

Install globally or run via `npx`:

```bash
npm install -g newsjack-mcp
```

### Authentication

Export your API key once:

```bash
export NEWSJACK_API_KEY=nj_ak_your_api_key
```

### Commands

```bash
# List your top stories (default: 10, min relevance 0.4, sorted by relevance)
newsjack stories
newsjack stories --limit 5 --sort recency --min-relevance 0.6 --category streaming

# Show one story in full
newsjack story <story-id>

# Create a Jack for an owned Story
newsjack generate <story-id> linkedin --style thought-leadership

# Roast a draft against the last 72h of trending stories
newsjack roast "Big news: we just dropped a new single" --platform twitter
```

---

## 3. TypeScript SDK (`@totalaudiopromo/newsjack-sdk`)

Install the SDK in your project:

```bash
pnpm add @totalaudiopromo/newsjack-sdk
# or
npm install @totalaudiopromo/newsjack-sdk
```

### Usage Example

```typescript
import { NewsjackClient, NewsjackApiError } from '@totalaudiopromo/newsjack-sdk'

const client = new NewsjackClient({
  apiKey: process.env.NEWSJACK_API_KEY, // nj_ak_*
})

// 1. Fetch top scored stories
const { stories } = await client.stories.list({
  minRelevance: 0.6,
  category: 'streaming',
})

// 2. Create a Jack and save its Post
if (stories.length > 0) {
  const post = await client.generate.post({
    storyId: stories[0].id,
    platform: 'linkedin',
    style: 'thought-leadership',
  })
  console.log(post.content)
}

// 3. Editorial Roast
const roast = await client.roast.critique({
  draftText: "Excited to share our new EP dropping this Friday!",
  platform: 'twitter',
})
console.log(roast.headlineVerdict, roast.actionableFixes)
```

---

## 4. MCP Tools Reference (21 Tools)

| Tool | Category | What it does |
| --- | --- | --- |
| `list_stories` | Intelligence | Scored feed (`limit`, `min_relevance`, `category` as an industry slug, `sort_by`) |
| `get_story` | Intelligence | Detailed story metadata and summaries by `story_id` |
| `generate_post` | Jack | Create a Jack for an owned Story and save it as a draft Post |
| `generate_post_dry_run` | Jack | Create a preview Jack without saving a Post; this still consumes generation allowance |
| `roast_post` | Editorial | Blunt critique and rewrite recommendations against trending stories |
| `get_voice_profile` | Voice | Inspect active custom voice profiles and writing constraints |
| `set_voice_profile` | Voice | Configure sample posts and tone rules |
| `get_generation_config` | Settings | Inspect Jack temperature, token ceiling and writing rules |
| `set_generation_config` | Settings | Update Jack temperature, token ceiling and writing rules |
| `list_sources` | Sources | View monitored RSS publications and web sources |
| `add_source` | Sources | Add custom RSS feed to the scanning queue |
| `remove_source` | Sources | Remove custom RSS feed |
| `toggle_source` | Sources | Pause or resume one of your custom RSS sources by `source_id` |
| `disable_global_source` | Sources | Mute a built-in publication by exact name |
| `enable_global_source` | Sources | Unmute a built-in publication |
| `list_scheduled` | Scheduling | List Posts by status; defaults to the scheduled queue, `status: "all"` lists every Post |
| `schedule_post` | Scheduling | Set when a Post should become ready for human approval |
| `cancel_scheduled` | Scheduling | Cancel a scheduled Post and return it to drafts |
| `export_to_tap` | Integration | Send a Jack to a new draft TAP campaign, or overwrite an existing campaign's goal |
| `get_usage_metrics` | Telemetry | Quota status and billing period renewal dates |
| `get_service_health` | Telemetry | Service status and AI provider failover checks |
