/**
 * NewsJack MCP Tool Registry
 * Single source of truth for all Agent Operations exposed over hosted JSON-RPC.
 * Compliant with Anthropic Connectors Directory & OpenAI Plugin/App store review criteria.
 */

import { z } from 'zod'
import type { McpToolDefinition } from './types'
import { createAgentOperationStore } from '@/lib/agent-operations/store'
import { normaliseFeedUrl } from '@/lib/engine/feed-url'
import { getVoiceProfile } from '@/lib/voice'
import { generatePost } from '@/lib/generate'
import { NOTES_MAX_CHARS } from '@/lib/writer-notes'
import { configuredModels } from '@/lib/ai'
import { observedHealth, readLastProbe } from '@/lib/ai-health'
import { exportJackToTap } from '@/lib/tap-export'
import {
  cancelScheduledPost,
  LISTABLE_POST_STATUSES,
  listPosts,
  schedulePost,
} from '@/lib/post-lifecycle'
import { roastPost } from '@/lib/roast-operation'
import { saveVoiceProfileUpdate } from '@/lib/voice-profile-write'
import { mergeJackSettings, presentJackSettings, readJackSettings } from '@/lib/jack-settings'
import { INDUSTRY_SLUG_SENTENCE } from '@/lib/domain/industries'

// ---------------------------------------------------------------------------
// Helper Formatters
// ---------------------------------------------------------------------------

function formatStory(story: any): string {
  const parts: string[] = []
  parts.push(`ID: ${story.id}`)
  parts.push(`Title: ${story.title}`)
  if (story.source_name) parts.push(`Source: ${story.source_name}`)
  if (story.url) parts.push(`URL: ${story.url}`)
  if (story.relevance_score !== undefined && story.relevance_score !== null) {
    parts.push(`Relevance: ${(story.relevance_score * 100).toFixed(0)}%`)
  }
  if (story.summary) parts.push(`Summary: ${story.summary}`)
  return parts.join('\n')
}

function formatVoiceProfile(profile: any): string {
  if (!profile) return 'No voice profile set. Using NewsJack house voice.'
  const lines: string[] = []
  lines.push(`Tone: ${profile.tone || 'Not specified'}`)
  lines.push(`Allow emojis: ${profile.allow_emojis ?? false}`)
  lines.push(`Allow em-dashes: ${profile.allow_em_dashes ?? false}`)
  lines.push(`Allow hashtags: ${profile.allow_hashtags ?? false}`)
  if (profile.sign_off) lines.push(`Sign-off: ${profile.sign_off}`)
  if (profile.avoid_words && profile.avoid_words.length > 0) {
    lines.push(`Avoid words: ${profile.avoid_words.join(', ')}`)
  }
  lines.push(...formatVoiceSamples(profile.sample_posts))
  return lines.join('\n')
}

function formatVoiceSamples(samples: unknown): string[] {
  if (!Array.isArray(samples) || samples.length === 0) return []
  return [
    `Sample posts (${samples.length}):`,
    ...samples.map((value, index) => {
      const post = String(value)
      const excerpt = post.length > 100 ? `${post.slice(0, 100)}...` : post
      return `  ${index + 1}. "${excerpt}"`
    }),
  ]
}

async function claimAgentGeneration(
  store: ReturnType<typeof createAgentOperationStore>,
  userId: string
): Promise<number> {
  const { data, error } = await store.rpc('claim_generation_for_user', {
    p_user_id: userId,
  })
  if (error) throw error
  return typeof data === 'number' ? data : -1
}

async function claimAgentRoast(
  store: ReturnType<typeof createAgentOperationStore>,
  userId: string
): Promise<number> {
  const { data, error } = await store.rpc('claim_roast_for_user', { p_user_id: userId })
  if (error) throw error
  return typeof data === 'number' ? data : -1
}

interface TapExportInput {
  content_id?: string
  content?: string
  platform?: string
  title?: string
}

async function resolveTapExport(userId: string, args: TapExportInput) {
  if (!args.content_id) {
    return {
      jack: args.content ?? '',
      platform: args.platform ?? 'linkedin',
      title: args.title ?? 'NewsJack export',
    }
  }

  const store = createAgentOperationStore()
  const { data, error } = await store
    .from('generated_content')
    .select('content, platform, title')
    .eq('id', args.content_id)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error(`Post ${args.content_id} was not found.`)
  return {
    jack: data.content,
    platform: data.platform,
    title: data.title ?? args.title ?? 'NewsJack export',
  }
}

function throwQueryError(error: unknown): void {
  if (error) throw error
}

function usageCount(value: number | null | undefined): number {
  return value ?? 0
}

function requireUsageLimits<T>(data: T | null, error: unknown, tier: string): T {
  if (error) throw error
  if (!data) throw new Error(`Tier limits are missing for ${tier}.`)
  return data
}

async function readUsageMetrics(userId: string) {
  const store = createAgentOperationStore()
  const date = new Date().toISOString().slice(0, 10)
  const [subscription, usage] = await Promise.all([
    store.from('subscriptions').select('tier').eq('user_id', userId).maybeSingle(),
    store
      .from('daily_usage')
      .select('content_generated, roasts_used')
      .eq('user_id', userId)
      .eq('date', date)
      .maybeSingle(),
  ])
  throwQueryError(subscription.error)
  throwQueryError(usage.error)

  const tier = subscription.data?.tier ?? 'free'
  const limitsResult = await store
    .from('tier_limits')
    .select('stories_per_day, roasts_per_day')
    .eq('tier', tier)
    .single()
  const limits = requireUsageLimits(limitsResult.data, limitsResult.error, tier)

  const jacks = usageCount(usage.data?.content_generated)
  const roasts = usageCount(usage.data?.roasts_used)
  return {
    tier,
    date,
    jacks: { used: jacks, limit: limits.stories_per_day },
    roasts: { used: roasts, limit: limits.roasts_per_day },
  }
}

// ---------------------------------------------------------------------------
// Tool Registry Definitions
// ---------------------------------------------------------------------------

export const MCP_TOOLS: McpToolDefinition[] = [
  // 1. list_stories
  {
    name: 'list_stories',
    title: 'List Music News Stories',
    description:
      'List the signed-in account’s scored news Stories, filtered by minimum relevance and industry and sorted by relevance or recency. ' +
      'Returns a readable summary per Story (ID, title, source, URL, relevance as a percentage, summary) and structuredContent { count, stories } where each Story has id, title, summary, source_name, url, relevance_score (0 to 1), detected_at, urgency, status and metadata. ' +
      'Use it to find what is worth writing about today, then pass a Story id to get_story for the full record or to generate_post to write a Jack from it. ' +
      'Only Stories NewsJack has already scanned into this account are returned; it does not fetch feeds or search the web. ' +
      'Read-only, no allowance used. Needs the read:stories scope; anonymous callers get an authentication error. An empty result means nothing matched, so lower min_relevance or drop category.',
    category: 'stories',
    requiredScopes: ['read:stories'],
    annotations: {
      title: 'List Music News Stories',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .default(10)
        .describe(
          'Maximum number of Stories to return. Integer from 1 to 50, default 10. Example: 20.'
        ),
      min_relevance: z
        .number()
        .min(0)
        .max(1)
        .default(0.4)
        .describe(
          'Lowest relevance_score to include, from 0 to 1 (default 0.4). The text output shows the same score as a percentage, so 0.7 means 70%. Use 0 to see everything.'
        ),
      sort_by: z
        .enum(['relevance', 'recency'])
        .default('relevance')
        .describe(
          "Sort order: 'relevance' (highest relevance_score first, the default) or 'recency' (newest detected_at first)."
        ),
      category: z
        .string()
        .optional()
        .describe(
          `Optional industry filter: the exact industry slug the Story was scanned for, one of ${INDUSTRY_SLUG_SENTENCE}. Example: 'live-touring'. Any other value matches nothing. Omit to include every industry the account follows.`
        ),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to list Stories.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        let query = supabase
          .from('stories')
          .select(
            'id, title, summary, source_name, url, relevance_score, detected_at, urgency, status, metadata'
          )
          .eq('user_id', context.userId)
          .gte('relevance_score', args.min_relevance ?? 0.4)

        if (args.category) {
          query = query.eq('metadata->>industry', args.category)
        }

        if (args.sort_by === 'recency') {
          query = query.order('detected_at', { ascending: false })
        } else {
          query = query.order('relevance_score', { ascending: false })
        }

        const { data, error } = await query.limit(args.limit ?? 10)

        if (error) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Failed to list Stories: ${error.message}` }],
          }
        }

        const stories = data ?? []
        return {
          content: [
            {
              type: 'text',
              text:
                stories.length > 0
                  ? stories.map(formatStory).join('\n---\n\n')
                  : 'No Stories matched those filters.',
            },
          ],
          structuredContent: { count: stories.length, stories },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to list Stories: ${err.message}` }],
        }
      }
    },
  },

  // 2. get_story
  {
    name: 'get_story',
    title: 'Get Single Story Details',
    description:
      'Retrieve complete details, full summary, publication metadata, and source URL for a specific story by ID. Use list_stories first to obtain valid story IDs.',
    category: 'stories',
    requiredScopes: ['read:stories'],
    annotations: {
      title: 'Get Single Story Details',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      story_id: z
        .string()
        .min(1)
        .describe('The unique identifier of the story (obtained from list_stories).'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to read a Story.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const { data, error } = await supabase
          .from('stories')
          .select('*')
          .eq('id', args.story_id)
          .eq('user_id', context.userId)
          .single()

        if (error) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Failed to read Story: ${error.message}` }],
          }
        }
        if (!data) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Story '${args.story_id}' not found. Use list_stories to find valid story IDs.`,
              },
            ],
          }
        }

        return {
          content: [{ type: 'text', text: formatStory(data) }],
          structuredContent: { story: data },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error fetching story: ${err.message}` }],
        }
      }
    },
  },

  // 3. generate_post
  {
    name: 'generate_post',
    title: 'Create Jack',
    description:
      'Create a Jack from an owned Story using the saved voice and output controls, then save it as a draft Post in the library. ' +
      'Returns the Jack text and the new Post id, which schedule_post and export_to_tap accept as content_id. Uses one generation from the daily allowance. ' +
      'Use generate_post_dry_run instead only when you want the text without a library entry; it costs the same allowance.',
    category: 'generation',
    requiredScopes: ['generate:posts'],
    annotations: {
      title: 'Create Jack',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: z.object({
      story_id: z.string().min(1).describe('The story ID to base the generation on.'),
      platform: z
        .enum(['twitter', 'linkedin', 'newsletter'])
        .describe('Target publishing platform.'),
      style: z
        .enum(['take', 'contrarian', 'thought-leadership', 'carousel', 'reel-script'])
        .default('take')
        .describe(
          "Post style angle: 'take' (quick opinion), 'contrarian' (counter-intuitive), 'thought-leadership' (deep breakdown)."
        ),
      voice_overrides: z
        .object({
          tone: z.string().optional().describe('Ad-hoc tone override for this generation.'),
          allow_emojis: z.boolean().optional().describe('Explicitly allow or deny emojis.'),
          allow_em_dashes: z.boolean().optional().describe('Explicitly allow or deny em-dashes.'),
          allow_hashtags: z.boolean().optional().describe('Explicitly allow or deny hashtags.'),
        })
        .optional()
        .describe('Optional per-request voice modifications.'),
      notes: z
        .string()
        .trim()
        .max(NOTES_MAX_CHARS)
        .optional()
        .describe(
          "The writer's own material for this post: their view, a voice-memo transcript or their own figures. The post is built around it."
        ),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to create a Jack.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const result = await generatePost(
          supabase,
          context.userId,
          {
            storyId: args.story_id,
            platform: args.platform,
            format: args.style,
            voiceOverrides: args.voice_overrides,
            notes: args.notes,
          },
          { claimGeneration: (userId) => claimAgentGeneration(supabase, userId) }
        )

        if (!result.contentId) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'The Jack was created, but its Post could not be saved.',
              },
            ],
            structuredContent: { jack: { text: result.content }, usage: result.usage },
          }
        }

        return {
          content: [
            {
              type: 'text',
              text: `Jack created for ${args.platform} [Post: ${result.contentId}]:\n\n${result.content}`,
            },
          ],
          structuredContent: {
            jack: {
              text: result.content,
              character_count: result.content.length,
              slop: result.slop,
              voice_status: result.voiceStatus,
            },
            post: {
              id: result.contentId,
              story_id: args.story_id,
              platform: result.platform,
              format: result.format,
            },
            usage: result.usage,
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to create Jack: ${err.message}` }],
        }
      }
    },
  },

  // 4. generate_post_dry_run
  {
    name: 'generate_post_dry_run',
    title: 'Preview Jack',
    description:
      'Create a Jack preview without saving a Post. The preview performs the normal paid model work and consumes one generation allowance, exactly like generate_post. ' +
      'Nothing is written to the library, so there is no Post id: to schedule or export the text afterwards, pass it as content to schedule_post or export_to_tap. Prefer generate_post when the Jack will probably be kept.',
    category: 'generation',
    requiredScopes: ['generate:posts'],
    annotations: {
      title: 'Preview Jack',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: z.object({
      story_id: z.string().min(1).describe('The story ID to evaluate against.'),
      platform: z.enum(['twitter', 'linkedin', 'newsletter']).describe('Target platform.'),
      style: z
        .enum(['take', 'contrarian', 'thought-leadership', 'carousel', 'reel-script'])
        .default('take'),
      voice_overrides: z
        .object({
          tone: z.string().optional(),
          allow_emojis: z.boolean().optional(),
          allow_em_dashes: z.boolean().optional(),
          allow_hashtags: z.boolean().optional(),
        })
        .optional(),
      notes: z
        .string()
        .trim()
        .max(NOTES_MAX_CHARS)
        .optional()
        .describe(
          "The writer's own material for this post: their view, a voice-memo transcript or their own figures. The post is built around it."
        ),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to preview a Jack.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const result = await generatePost(
          supabase,
          context.userId,
          {
            storyId: args.story_id,
            platform: args.platform,
            mode: 'preview',
            format: args.style,
            voiceOverrides: args.voice_overrides,
            notes: args.notes,
          },
          { claimGeneration: (userId) => claimAgentGeneration(supabase, userId) }
        )

        return {
          content: [
            {
              type: 'text',
              text: `[JACK PREVIEW]\nPlatform: ${result.platform}\nAllowance: ${result.usage.used}/${result.usage.limit}\n\n${result.content}`,
            },
          ],
          structuredContent: {
            jack: {
              text: result.content,
              character_count: result.content.length,
              slop: result.slop,
              voice_status: result.voiceStatus,
            },
            usage: result.usage,
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Jack preview failed: ${err.message}` }],
        }
      }
    },
  },

  // 5. roast_post
  {
    name: 'roast_post',
    title: 'Roast Draft Post',
    description:
      'Evaluate a draft social post against the live music industry news cycle. Returns critical editorial feedback, quality score (0-100), timeliness verdict, and an improved rewrite. Does NOT publish or modify content.',
    category: 'generation',
    requiredScopes: ['roast:posts'],
    annotations: {
      title: 'Roast Draft Post',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: z.object({
      post_content: z
        .string()
        .min(5)
        .max(4000)
        .describe('The draft post text to critique and improve.'),
      platform: z
        .enum(['twitter', 'linkedin'])
        .default('twitter')
        .describe('Target social platform (default twitter).'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const result = await roastPost(
          supabase,
          context.userId,
          args.post_content,
          args.platform,
          'agent',
          { claimRoast: (userId) => claimAgentRoast(supabase, userId) }
        )
        const roastResult = result.roast
        const textSummary = [
          `Editorial Score: ${roastResult.overall_score}/100 (${roastResult.timeliness.status})`,
          `Verdict: ${roastResult.verdict}`,
          `\nScores:`,
          `  - Hook: ${roastResult.scores.hook.score}/10 (${roastResult.scores.hook.comment})`,
          `  - Voice: ${roastResult.scores.voice.score}/10 (${roastResult.scores.voice.comment})`,
          `  - Platform Fit: ${roastResult.scores.platform_fit.score}/10 (${roastResult.scores.platform_fit.comment})`,
          `  - Timeliness: ${roastResult.scores.trend_timeliness.score}/10 (${roastResult.scores.trend_timeliness.comment})`,
          `\nRecommended Rewrite:\n${roastResult.rewrite}`,
        ].join('\n')

        return {
          content: [{ type: 'text', text: textSummary }],
          structuredContent: {
            ...roastResult,
            roast_id: result.roastId,
            share_id: result.shareId,
            usage: result.usage,
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Roast failed: ${err.message}. Please verify post_content is valid text.`,
            },
          ],
        }
      }
    },
  },

  // 6. get_voice_profile
  {
    name: 'get_voice_profile',
    title: 'Get Brand Voice Profile',
    description:
      'Retrieve the authenticated user brand voice profile including tone guidelines, sample posts, forbidden words, and style formatting toggles. Returns null if default house voice is active.',
    category: 'voice',
    requiredScopes: ['read:voice'],
    annotations: {
      title: 'Get Brand Voice Profile',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({}),
    handler: async (_args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to read a voice profile.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const { data: profile, error } = await supabase
          .from('voice_profiles')
          .select(
            'id, user_id, name, tone, sample_posts, avoid_words, allow_em_dashes, allow_emojis, allow_hashtags, sign_off, is_default, default_heat, default_humanise, default_formality, default_length, default_include_source, generation, created_at, updated_at'
          )
          .eq('user_id', context.userId)
          .eq('is_default', true)
          .maybeSingle()

        if (error) throw error
        return {
          content: [{ type: 'text', text: formatVoiceProfile(profile) }],
          structuredContent: { voice_profile: profile },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to load voice profile: ${err.message}` }],
        }
      }
    },
  },

  // 7. set_voice_profile
  {
    name: 'set_voice_profile',
    title: 'Update Brand Voice Profile',
    description:
      'Save custom brand voice settings (tone, sample posts, avoid words, emoji/hashtag rules) for the authenticated user. Applied to future Jacks.',
    category: 'voice',
    requiredScopes: ['manage:voice'],
    annotations: {
      title: 'Update Brand Voice Profile',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      name: z.string().min(1).max(80).optional().describe('Display name for the voice profile.'),
      tone: z
        .string()
        .optional()
        .describe("Description of desired tone, e.g. 'sharp, witty, industry-insider'."),
      sample_posts: z
        .array(z.string())
        .optional()
        .describe('Representative real posts demonstrating your voice.'),
      avoid_words: z
        .array(z.string())
        .optional()
        .describe('Specific words or jargon to exclude from Jacks.'),
      allow_emojis: z.boolean().optional().describe('Whether emojis are allowed in Jacks.'),
      allow_em_dashes: z.boolean().optional().describe('Whether em-dashes are permitted.'),
      allow_hashtags: z.boolean().optional().describe('Whether hashtags are permitted.'),
      sign_off: z
        .string()
        .optional()
        .describe("Optional recurring sign-off line, e.g. 'More soon.'"),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to save voice profile.' }],
          }
        }
        const data = await saveVoiceProfileUpdate(createAgentOperationStore(), context.userId, args)

        return {
          content: [
            {
              type: 'text',
              text: `Voice profile updated successfully.\n${formatVoiceProfile(data)}`,
            },
          ],
          structuredContent: { voice_profile: data },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to save voice profile: ${err.message}` }],
        }
      }
    },
  },

  // 8. get_generation_config
  {
    name: 'get_generation_config',
    title: 'Get Jack Settings',
    description:
      'Retrieve the sampling, length, and additional writing rules applied when NewsJack creates a Jack.',
    category: 'generation',
    requiredScopes: ['generate:posts'],
    annotations: {
      title: 'Get Jack Settings',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({}),
    handler: async (_args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to read Jack settings.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const { data: profile, error } = await supabase
          .from('voice_profiles')
          .select('generation')
          .eq('user_id', context.userId)
          .eq('is_default', true)
          .maybeSingle()

        if (error) throw error

        const effectiveConfig = presentJackSettings(readJackSettings(profile?.generation))
        return {
          content: [
            {
              type: 'text',
              text: `Model chain: managed\nTemperature: ${effectiveConfig.temperature}\nMax tokens: ${effectiveConfig.max_tokens}\nExtra rules: ${effectiveConfig.extra_rules || '(none)'}`,
            },
          ],
          structuredContent: { generation_config: effectiveConfig },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to load config: ${err.message}` }],
        }
      }
    },
  },

  // 9. set_generation_config
  {
    name: 'set_generation_config',
    title: 'Update Jack Settings',
    description: 'Update the sampling, length, and additional writing rules used for future Jacks.',
    category: 'generation',
    requiredScopes: ['generate:posts'],
    annotations: {
      title: 'Update Jack Settings',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      temperature: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe('Sampling temperature between 0.0 and 1.0 (default 0.7).'),
      max_tokens: z
        .number()
        .int()
        .min(100)
        .max(4096)
        .optional()
        .describe('Maximum tokens in completion (default 1024).'),
      extra_rules: z
        .string()
        .optional()
        .describe('Additional instructions appended to the generation system prompt.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to update Jack settings.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const { data: existing, error: readError } = await supabase
          .from('voice_profiles')
          .select('id, generation')
          .eq('user_id', context.userId)
          .eq('is_default', true)
          .maybeSingle()

        if (readError) throw readError

        const generation = mergeJackSettings(existing?.generation, {
          ...(args.temperature !== undefined ? { temperature: args.temperature } : {}),
          ...(args.max_tokens !== undefined ? { max_tokens: args.max_tokens } : {}),
          ...(args.extra_rules !== undefined ? { extra_rules: args.extra_rules } : {}),
        })

        const write = existing
          ? supabase
              .from('voice_profiles')
              .update({ generation, updated_at: new Date().toISOString() })
              .eq('id', existing.id)
              .eq('user_id', context.userId)
          : supabase.from('voice_profiles').insert({
              user_id: context.userId,
              name: 'My voice',
              is_default: true,
              generation,
            })

        const { data, error } = await write.select('generation').single()

        if (error) throw error

        return {
          content: [
            {
              type: 'text',
              text: `Jack settings saved.\nTemperature: ${readJackSettings(data.generation).temperature}\nMax tokens: ${readJackSettings(data.generation).max_tokens}`,
            },
          ],
          structuredContent: {
            generation_config: presentJackSettings(readJackSettings(data.generation)),
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to save Jack settings: ${err.message}` }],
        }
      }
    },
  },

  // 10. list_sources
  {
    name: 'list_sources',
    title: 'List News Monitoring Sources',
    description:
      'List all news sources monitored for your account, including custom RSS feeds and disabled global source overrides.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'List News Monitoring Sources',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({}),
    handler: async (_args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to list sources.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const [customResult, disabledResult] = await Promise.all([
          supabase.from('user_sources').select('*').eq('user_id', context.userId),
          supabase.from('disabled_global_sources').select('*').eq('user_id', context.userId),
        ])

        if (customResult.error) throw customResult.error
        if (disabledResult.error) throw disabledResult.error

        const customSources = customResult.data ?? []
        const disabledGlobals = disabledResult.data ?? []

        const customStr = customSources.length
          ? customSources
              .map(
                (s) => `  - [${s.id}] ${s.name} (${s.url}) [${s.is_active ? 'active' : 'paused'}]`
              )
              .join('\n')
          : '  (No custom sources added)'
        const disabledStr = disabledGlobals.length
          ? disabledGlobals.map((d) => `  - ${d.source_name} (${d.industry_slug})`).join('\n')
          : '  (All global industry sources enabled)'

        return {
          content: [
            {
              type: 'text',
              text: `Custom Sources:\n${customStr}\n\nDisabled Global Sources:\n${disabledStr}`,
            },
          ],
          structuredContent: {
            custom_sources: customSources,
            disabled_global_sources: disabledGlobals,
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to list sources: ${err.message}` }],
        }
      }
    },
  },

  // 11. add_source
  {
    name: 'add_source',
    title: 'Add Custom News Source',
    description:
      'Add a new RSS or Atom feed URL to automated news monitoring. Feeds are polled every 5 minutes.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'Add Custom News Source',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: z.object({
      name: z
        .string()
        .min(1)
        .max(100)
        .describe("Human-readable label for the feed, e.g. 'Resident Advisor News'."),
      url: z.string().url().describe('Valid RSS or Atom XML feed URL.'),
      industry_slug: z.string().default('music').describe("Industry topic slug (default 'music')."),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to add source.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const feedUrl = normaliseFeedUrl(args.url)
        const { data, error } = await supabase
          .from('user_sources')
          .insert({
            user_id: context.userId,
            name: args.name,
            url: feedUrl,
            industry_slug: args.industry_slug || 'music',
            is_active: true,
          })
          .select()
          .single()

        if (error) throw error

        return {
          content: [
            {
              type: 'text',
              text: `Source added: ${data.name} (${data.url}). Monitoring begins on next cycle.`,
            },
          ],
          structuredContent: { source: data },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to add source: ${err.message}` }],
        }
      }
    },
  },

  // 12. remove_source
  {
    name: 'remove_source',
    title: 'Remove Custom News Source',
    description: 'Delete a custom news feed by its ID. Use list_sources to find source IDs.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'Remove Custom News Source',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      source_id: z.string().min(1).describe('Unique ID of the custom source to delete.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const { data, error } = await supabase
          .from('user_sources')
          .delete()
          .eq('id', args.source_id)
          .eq('user_id', context.userId)
          .select('id')
          .maybeSingle()

        if (error) throw error
        if (!data) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Source ${args.source_id} was not found.` }],
          }
        }

        return {
          content: [{ type: 'text', text: `Source ${args.source_id} removed.` }],
          structuredContent: { success: true, removed_id: args.source_id },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to remove source: ${err.message}` }],
        }
      }
    },
  },

  // 13. toggle_source
  {
    name: 'toggle_source',
    title: 'Toggle Custom Source Active State',
    description:
      'Pause or resume one of the account’s own custom RSS sources, identified by source_id from list_sources. ' +
      'It only works on feeds added with add_source. To mute or unmute one of NewsJack’s built-in publications, use disable_global_source and enable_global_source, which take the publication name instead. ' +
      'Reversible and idempotent: setting the same value twice changes nothing. Pausing keeps the source configured; remove_source deletes it.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'Toggle Custom Source Active State',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      source_id: z
        .string()
        .min(1)
        .describe('ID of a custom source, as returned by list_sources or add_source.'),
      active: z.boolean().describe('true to resume polling, false to pause it.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const { data, error } = await supabase
          .from('user_sources')
          .update({ is_active: args.active })
          .eq('id', args.source_id)
          .eq('user_id', context.userId)
          .select()
          .single()

        if (error) throw error

        return {
          content: [
            {
              type: 'text',
              text: `Source ${data.name} is now ${args.active ? 'active' : 'paused'}.`,
            },
          ],
          structuredContent: { source: data },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to toggle source: ${err.message}` }],
        }
      }
    },
  },

  // 14. disable_global_source
  {
    name: 'disable_global_source',
    title: 'Disable Global Industry Source',
    description:
      'Mute one of NewsJack’s built-in publications so its Stories stop appearing in this account’s feed. ' +
      'Identify it by its exact publication name. For a custom RSS feed the account added itself, use toggle_source with its source_id instead. ' +
      'Reversible with enable_global_source and idempotent.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'Disable Global Industry Source',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      source_name: z
        .string()
        .min(1)
        .describe("Exact name of the global source, e.g. 'Music Business Worldwide'."),
      industry_slug: z
        .string()
        .default('music')
        .describe("Industry category slug (default 'music')."),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const { error } = await supabase.from('disabled_global_sources').upsert(
          {
            user_id: context.userId,
            source_name: args.source_name,
            industry_slug: args.industry_slug,
          },
          { onConflict: 'user_id,source_name' }
        )

        if (error) throw error

        return {
          content: [
            { type: 'text', text: `Global source "${args.source_name}" disabled for your feed.` },
          ],
          structuredContent: { disabled_source: args.source_name },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to disable global source: ${err.message}` }],
        }
      }
    },
  },

  // 15. enable_global_source
  {
    name: 'enable_global_source',
    title: 'Enable Global Industry Source',
    description:
      'Unmute a built-in publication previously muted with disable_global_source, so its Stories return to this account’s feed. ' +
      'Pass the same exact name; list_sources shows the muted ones. Custom RSS feeds are resumed with toggle_source instead. Idempotent: unmuting a publication that is not muted changes nothing.',
    category: 'sources',
    requiredScopes: ['manage:sources'],
    annotations: {
      title: 'Enable Global Industry Source',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      source_name: z.string().min(1).describe('Exact name of the global source to re-enable.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const { error } = await supabase
          .from('disabled_global_sources')
          .delete()
          .eq('user_id', context.userId)
          .eq('source_name', args.source_name)

        if (error) throw error

        return {
          content: [{ type: 'text', text: `Global source "${args.source_name}" re-enabled.` }],
          structuredContent: { enabled_source: args.source_name },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to enable global source: ${err.message}` }],
        }
      }
    },
  },

  // 16. list_scheduled
  {
    name: 'list_scheduled',
    title: 'List Scheduled Posts Queue',
    description:
      'List the signed-in account’s Posts from the library, filtered by lifecycle status and ordered by scheduled_for (soonest first, unscheduled last). ' +
      'By default it returns the scheduled queue. Pass status "all" to list every Post (drafts, waiting, posted and failed), which makes it the general Post listing tool. ' +
      'Statuses: draft (saved, no time set), scheduled (time set), ready (the time has passed and the Post is waiting for a person to publish it in the dashboard; nothing posts automatically), publishing, posted and failed. ' +
      'Returns a numbered summary with the first 8 characters of each id and the first 80 characters of text, plus structuredContent { count, posts } with the full Post rows (id, platform, content, status, scheduled_for, title, story_id, published_url). ' +
      'Use the full id with schedule_post, cancel_scheduled or export_to_tap. Read-only; needs the manage:schedule scope.',
    category: 'schedule',
    requiredScopes: ['manage:schedule'],
    annotations: {
      title: 'List Scheduled Posts Queue',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      status: z
        .enum(LISTABLE_POST_STATUSES)
        .default('scheduled')
        .describe(
          "Which Posts to return: one of draft, scheduled, ready, publishing, posted or failed, or 'all' for every status. Default 'scheduled'."
        ),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(20)
        .describe('Maximum number of Posts to return. Integer from 1 to 100, default 20.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to list posts.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const posts = await listPosts(supabase, context.userId, {
          status: args.status,
          limit: args.limit,
        })

        if (posts.length === 0) {
          return {
            content: [{ type: 'text', text: 'No scheduled posts found.' }],
            structuredContent: { count: 0, posts: [] },
          }
        }

        const summary = posts
          .map(
            (p, idx) =>
              `${idx + 1}. [${p.id.slice(0, 8)}] (${p.platform.toUpperCase()}) ${p.scheduled_for ? new Date(p.scheduled_for).toLocaleString('en-GB') : 'Unscheduled'} - ${p.status}\n   "${p.content.slice(0, 80)}..."`
          )
          .join('\n\n')

        return {
          content: [{ type: 'text', text: summary }],
          structuredContent: { count: posts.length, posts },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to list scheduled posts: ${err.message}` }],
        }
      }
    },
  },

  // 17. schedule_post
  {
    name: 'schedule_post',
    title: 'Schedule Post for Publishing',
    description:
      'Schedule a draft post for publishing at a designated future time. Supply content directly or reference existing content_id.',
    category: 'schedule',
    requiredScopes: ['manage:schedule'],
    annotations: {
      title: 'Schedule Post for Publishing',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: z.object({
      content_id: z.string().optional().describe('Existing Post ID to schedule.'),
      content: z.string().optional().describe('Post text if scheduling new draft directly.'),
      platform: z
        .enum(['twitter', 'linkedin', 'newsletter'])
        .optional()
        .describe('Target publishing platform.'),
      scheduled_for: z
        .string()
        .describe('ISO 8601 target publish timestamp (e.g. 2026-08-25T14:00:00Z).'),
      title: z.string().optional().describe('Optional title for dashboard queue.'),
      story_id: z.string().optional().describe('Optional originating story ID.'),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to schedule post.' }],
          }
        }
        const supabase = await createAgentOperationStore()
        const post = await schedulePost(supabase, context.userId, {
          postId: args.content_id,
          content: args.content,
          platform: args.platform,
          scheduledFor: args.scheduled_for,
          title: args.title,
          storyId: args.story_id,
          source: 'agent',
        })

        return {
          content: [
            {
              type: 'text',
              text: `Post ${post.id} scheduled for ${post.scheduled_for}.`,
            },
          ],
          structuredContent: { post },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to schedule post: ${err.message}` }],
        }
      }
    },
  },

  // 18. cancel_scheduled
  {
    name: 'cancel_scheduled',
    title: 'Cancel Scheduled Post',
    description:
      'Cancel a scheduled Post: move it from scheduled or ready back to draft and clear its scheduled time, so it leaves the publishing queue. ' +
      'The Post and its text are kept in the library; schedule it again with schedule_post. Idempotent: a Post that is already a draft is reported unchanged. ' +
      'A Post that is publishing, posted or failed cannot be cancelled and returns an error. Find the id with list_scheduled.',
    category: 'schedule',
    requiredScopes: ['manage:schedule'],
    annotations: {
      title: 'Cancel Scheduled Post',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({
      content_id: z
        .string()
        .min(1)
        .describe(
          'Full Post id (not the 8-character prefix) from list_scheduled or schedule_post.'
        ),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const supabase = await createAgentOperationStore()
        const result = await cancelScheduledPost(supabase, context.userId, args.content_id)

        return {
          content: [
            {
              type: 'text',
              text: result.changed
                ? `Scheduled Post ${result.post.id} cancelled and returned to drafts.`
                : `Post ${result.post.id} was already a draft.`,
            },
          ],
          structuredContent: result,
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to cancel post: ${err.message}` }],
        }
      }
    },
  },

  // 19. export_to_tap
  {
    name: 'export_to_tap',
    title: 'Export to Total Audio Promo Pipeline',
    description:
      'Send one Jack to a Total Audio Promo (TAP) campaign, creating a new draft campaign or writing into an existing one, and return TAP’s receipt. ' +
      'TAP is a separate product, so only call this when the person has asked for the Jack in TAP. ' +
      'Provide either content_id (a saved Post; its text, platform and title are used) or content (raw text). ' +
      'Without campaign_id it creates a draft TAP campaign named after title and stores the Jack as its goal. With campaign_id it overwrites that campaign’s existing goal field with the Jack, which cannot be undone from NewsJack. ' +
      'The write goes through the TAP API key configured on the NewsJack server (TAP_API_KEY), not a per-user TAP login, and fails if that key is missing or TAP refuses. ' +
      'Returns structuredContent { receipt: { campaignId, campaignUrl, created, acknowledgedAt } }. Not idempotent: repeating it without campaign_id creates another campaign. Needs the generate:posts scope; no NewsJack allowance is used.',
    category: 'schedule',
    requiredScopes: ['generate:posts'],
    annotations: {
      title: 'Export to Total Audio Promo Pipeline',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: z.object({
      content_id: z
        .string()
        .optional()
        .describe(
          'Full id of a saved Post owned by this account, from generate_post or list_scheduled. When set, its text, platform and title are used and content and platform are ignored.'
        ),
      content: z
        .string()
        .optional()
        .describe(
          'Jack text to export when there is no saved Post, for example the output of generate_post_dry_run. Required if content_id is omitted.'
        ),
      platform: z
        .string()
        .default('linkedin')
        .describe(
          "Platform label written into the TAP goal as '[NewsJack <platform>]', e.g. 'linkedin' (default), 'twitter' or 'newsletter'. Ignored when content_id is set."
        ),
      title: z
        .string()
        .optional()
        .describe(
          "Name for a new TAP campaign, e.g. 'Spring single newsjack'. A saved Post's own title wins; defaults to 'NewsJack export'."
        ),
      campaign_id: z
        .string()
        .optional()
        .describe(
          'ID of an existing TAP campaign to write into. Its goal field is replaced with the Jack. Omit to create a new draft campaign instead.'
        ),
    }),
    handler: async (args, context) => {
      try {
        if (!context.userId) {
          return { isError: true, content: [{ type: 'text', text: 'Authentication required.' }] }
        }
        const prepared = await resolveTapExport(context.userId, args)
        if (!prepared.jack.trim()) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Provide content_id or Jack text to export.' }],
          }
        }

        const receipt = await exportJackToTap({
          apiKey: process.env.TAP_API_KEY ?? '',
          campaignId: args.campaign_id,
          jack: prepared.jack,
          platform: prepared.platform,
          title: prepared.title,
        })

        return {
          content: [
            {
              type: 'text',
              text: `TAP acknowledged the Jack in campaign ${receipt.campaignId}.`,
            },
          ],
          structuredContent: { receipt },
        }
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Export failed: ${err.message}` }] }
      }
    },
  },

  // 20. get_usage_metrics
  {
    name: 'get_usage_metrics',
    title: 'Get Account Usage',
    description:
      'Retrieve today’s observed Jack and roast usage with the authenticated account’s tier limits.',
    category: 'analytics',
    requiredScopes: ['read:stories'],
    annotations: {
      title: 'Get Account Usage & Quota Metrics',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: z.object({}),
    handler: async (_args, context) => {
      try {
        if (!context.userId) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Authentication required to read usage.' }],
          }
        }
        const usage = await readUsageMetrics(context.userId)

        return {
          content: [
            {
              type: 'text',
              text: `Plan: ${usage.tier.toUpperCase()}\nJacks today: ${usage.jacks.used}/${usage.jacks.limit}\nRoasts today: ${usage.roasts.used}/${usage.roasts.limit}`,
            },
          ],
          structuredContent: {
            tier: usage.tier,
            period: 'daily',
            date: usage.date,
            jacks: {
              ...usage.jacks,
              remaining: Math.max(0, usage.jacks.limit - usage.jacks.used),
            },
            roasts: {
              ...usage.roasts,
              remaining: Math.max(0, usage.roasts.limit - usage.roasts.used),
            },
          },
        }
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to fetch usage: ${err.message}` }],
        }
      }
    },
  },

  // 21. get_service_health
  {
    name: 'get_service_health',
    title: 'Get NewsJack Service Health',
    description:
      'Report the most recent observed health of the NewsJack model chain, including an unknown state when no recent probe exists.',
    category: 'system',
    requiredScopes: [],
    annotations: {
      title: 'Get NewsJack Service Health',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: z.object({}),
    handler: async () => {
      const health = observedHealth(await readLastProbe())
      const status = {
        service: 'newsjack-ai',
        models: configuredModels(),
        probed: false,
        timestamp: new Date().toISOString(),
        ...health,
        mcp_protocol_version: '2024-11-05',
      }
      return {
        content: [
          {
            type: 'text',
            text: `NewsJack model health: ${status.status.toUpperCase()} (${status.reason ?? 'recent probe'})`,
          },
        ],
        structuredContent: status,
      }
    },
  },
]

export function getToolByName(name: string): McpToolDefinition | undefined {
  return MCP_TOOLS.find((t) => t.name === name)
}
