# @totalaudiopromo/newsjack-sdk

TypeScript SDK for the [NewsJack](https://newsjack.cc) hosted Agent Operations API.

## Installation

```bash
npm install @totalaudiopromo/newsjack-sdk
# or
pnpm add @totalaudiopromo/newsjack-sdk
# or
bun add @totalaudiopromo/newsjack-sdk
```

## Quick Start

```typescript
import { NewsjackClient } from '@totalaudiopromo/newsjack-sdk'

// Authenticate via environment variable NEWSJACK_API_KEY or direct parameter
const client = new NewsjackClient({
  apiKey: process.env.NEWSJACK_API_KEY, // nj_ak_*
})

// 1. Fetch top scored stories
const { stories } = await client.stories.list({
  minRelevance: 0.6,
  limit: 5,
})

// 2. Create a Jack and save it as a draft Post
if (stories.length > 0) {
  const post = await client.generate.post({
    storyId: stories[0].id,
    platform: 'linkedin',
    style: 'thought-leadership',
  })
  console.log(post.content)
}

// 3. Roast an existing draft against 72h trending cycles
const critique = await client.roast.critique({
  draftText: "Excited to announce our new single dropping this Friday!",
  platform: 'twitter',
})
console.log(critique.headlineVerdict, critique.actionableFixes)
```

## Capabilities

- **`client.agentOperations`**: Discover and invoke all 21 hosted operations.
- **`client.stories`**: List and retrieve owned, scored Stories.
- **`client.generate`**: Create a Jack from an owned Story and save it as a draft Post.
- **`client.roast`**: Critique a draft against current music-industry news.
- **`client.voiceProfiles`**: Read and update the account's single active voice profile.
- **`client.health`**: Read the last observed model-chain health. Live probes are cron-only.

The `briefings` and `engine` resources remain for source compatibility, but reject with
`UNSUPPORTED_OPERATION` before making a network request. They are not hosted Agent Operations.
Unsupported legacy options on supported resources fail explicitly instead of being silently ignored.

## Error Handling

All failed API requests reject with a structured `NewsjackApiError`:

```typescript
import { NewsjackApiError } from '@totalaudiopromo/newsjack-sdk'

try {
  await client.generate.post({ storyId: '...', platform: 'twitter' })
} catch (err) {
  if (err instanceof NewsjackApiError) {
    console.error(`Error (${err.status}): ${err.code} - ${err.message}`)
    if (err.isRetryable) {
      console.log('Provider rate-limited or failover in progress. Retry recommended.')
    }
  }
}
```

## License

MIT © Total Audio Promo / Chris Schofield
