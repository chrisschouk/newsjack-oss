import type { ModelContextTool, ToolInput } from '../model-context'
import type { Fetcher } from './briefings'

const PLATFORMS = ['twitter', 'linkedin', 'newsletter'] as const
type Platform = (typeof PLATFORMS)[number]

function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && (PLATFORMS as readonly string[]).includes(value)
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} is required.`)
  return value.trim()
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

async function failureMessage(response: Response): Promise<string> {
  if (response.status === 401) return 'Sign in to NewsJack to save an idea.'
  const body = (await response.json().catch(() => ({}))) as { error?: string }
  return body.error ?? `NewsJack could not save the idea (HTTP ${response.status}).`
}

/**
 * `save_idea`: keep a post idea as a Post in the signed-in person's library.
 *
 * It goes through the same `/api/settings/schedule` path the Post Library uses,
 * so the row is a real Post: it becomes "ready", meaning waiting for you, at
 * the chosen time (an hour from now by default) and it is published only when
 * a person presses Publish. `consequentialHint` is set because it writes to the
 * account; the browser may ask before running it.
 */
export function saveIdeaTool(fetcher: Fetcher): ModelContextTool {
  return {
    name: 'save_idea',
    title: 'Save a post idea',
    description:
      'Save a post idea into the signed-in user’s NewsJack Post Library as a Post waiting for their approval. Provide the post text and platform; optionally a title, the Story it came from and when it should be ready. Nothing is published: the user reviews it at /dashboard/content and presses Publish themselves.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The post text, as it would be published.' },
        platform: {
          type: 'string',
          enum: [...PLATFORMS],
          description: 'Where the post is for.',
        },
        title: { type: 'string', description: 'A short label for the library. Optional.' },
        story_id: {
          type: 'string',
          description: 'The NewsJack Story this idea comes from, if any. Must belong to the user.',
        },
        ready_at: {
          type: 'string',
          format: 'date-time',
          description:
            'When the Post should become ready for approval, ISO 8601. Defaults to one hour from now.',
        },
      },
      required: ['content', 'platform'],
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: true },
    execute: async (input: ToolInput, { signal }) => {
      const content = requiredText(input.content, 'content')
      if (!isPlatform(input.platform)) {
        throw new Error(`platform must be one of ${PLATFORMS.join(', ')}.`)
      }

      const response = await fetcher('/api/settings/schedule', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          action: 'schedule',
          content,
          platform: input.platform,
          title: optionalText(input.title),
          story_id: optionalText(input.story_id),
          scheduled_for: optionalText(input.ready_at),
        }),
      })
      if (!response.ok) throw new Error(await failureMessage(response))

      const { post } = (await response.json()) as {
        post: { id: string; status: string; scheduled_for?: string | null; platform: string }
      }
      return {
        saved: true,
        post: {
          id: post.id,
          platform: post.platform,
          status: post.status,
          readyAt: post.scheduled_for ?? null,
        },
        next: 'It will appear in the Post Library at /dashboard/content and become "waiting for you" at the ready time. Nothing is published until the user presses Publish.',
      }
    },
  }
}
