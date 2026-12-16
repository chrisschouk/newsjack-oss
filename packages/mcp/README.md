# newsjack-mcp

[Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server and CLI adapter for [NewsJack](https://newsjack.cc) hosted Agent Operations.

## Installation

Run directly with `npx` or install globally:

```bash
# Run directly with npx
npx newsjack-mcp mcp

# Or install globally
npm install -g newsjack-mcp
```

## Quick Start: Claude Desktop & Claude Code

### Claude Code

NewsJack ships project-level `.mcp.json` support. You can also add it via CLI:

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

## Terminal CLI Usage

```bash
# 1. List top scored stories
newsjack stories --min-relevance 0.6 --limit 5

# 2. View story details
newsjack story <story-id>

# 3. Create a Jack for an owned Story
newsjack generate <story-id> linkedin --style thought-leadership

# 4. Roast a draft against the current news cycle
newsjack roast "Big news: our single is dropping this Friday!" --platform twitter
```

## MCP Tools Exposed (21 Tools)

1. **`list_stories`**: List the account's scored Stories, filtered by minimum relevance and industry slug, sorted by relevance or recency.
2. **`get_story`**: Retrieve full metadata and summary for a single story.
3. **`generate_post`**: Create a Jack for an owned Story and save it as a draft Post.
4. **`generate_post_dry_run`**: Preview a Jack without saving a Post. The preview consumes generation allowance.
5. **`roast_post`**: Editorial critique against active 72-hour news cycles.
6. **`get_voice_profile`**: Inspect active voice profile and constraints.
7. **`set_voice_profile`**: Configure custom brand voice samples and avoid-phrases.
8. **`get_generation_config`**: Get Jack temperature, token ceiling and writing rules.
9. **`set_generation_config`**: Update Jack temperature, token ceiling and writing rules.
10. **`list_sources`**: List monitored RSS and publication sources.
11. **`add_source`**: Queue custom RSS feed for monitoring.
12. **`remove_source`**: Remove custom RSS feed.
13. **`toggle_source`**: Pause or resume one of your own custom RSS sources by `source_id`.
14. **`disable_global_source`**: Mute a built-in publication by its exact name.
15. **`enable_global_source`**: Unmute a built-in publication muted with `disable_global_source`.
16. **`list_scheduled`**: List Posts by lifecycle status. Defaults to the scheduled queue; `status: "all"` lists every Post.
17. **`schedule_post`**: Set when a Post should become ready for human approval.
18. **`cancel_scheduled`**: Cancel a scheduled Post and return it to drafts.
19. **`export_to_tap`**: Send a Jack to a new draft Total Audio Promo campaign, or overwrite an existing campaign's goal with it.
20. **`get_usage_metrics`**: Check tier limits and quota reset dates.
21. **`get_service_health`**: Monitor service status and AI failover diagnostics.

## License

MIT © Total Audio Promo / Chris Schofield
