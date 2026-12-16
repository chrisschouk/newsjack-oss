/**
 * Types and interfaces for the NewsJack SDK.
 */

export type StoryCategory =
  | 'streaming'
  | 'ai_tech'
  | 'festivals_live'
  | 'industry_moves'
  | 'indie_diy'
  | 'creator_economy'
  | 'policy_legal'
  | 'sync_licensing'
  | 'web3_music'
  | 'radio_airplay'
  | 'music_gear'
  | 'record_labels'
  | 'general'

export type StorySort = 'relevance' | 'recency' | 'trending'

export type SocialPlatform = 'twitter' | 'linkedin' | 'newsletter' | 'threads' | 'instagram'

export interface Story {
  id: string
  title: string
  url: string
  source: string
  summary: string
  publishedAt: string
  relevanceScore: number
  category: StoryCategory
  industryFocus?: string
  communityHeat?: number
  hotTakeAngles?: string[]
  tags?: string[]
  createdAt?: string
}

export interface StoryListParams {
  limit?: number
  offset?: number
  minRelevance?: number
  category?: StoryCategory | string
  search?: string
  sort?: StorySort
  timeframeHours?: number
}

export interface StoryListResponse {
  stories: Story[]
  total: number
  hasMore: boolean
}

export interface OutputControls {
  conviction?: 'spicy' | 'nuanced' | 'measured' | 'provocative'
  goal?: 'spark_debate' | 'educate' | 'entertain' | 'curate' | 'break_news'
  pov?: 'insider' | 'contrarian' | 'practitioner' | 'enthusiast'
}

export interface GeneratePostParams {
  storyId: string
  platform: SocialPlatform
  style?: 'take' | 'contrarian' | 'thought-leadership' | 'carousel' | 'reel-script'
  voiceOverrides?: {
    tone?: string
    allow_emojis?: boolean
    allow_em_dashes?: boolean
    allow_hashtags?: boolean
  }
  /** @deprecated Not part of the hosted Agent Operation contract. */
  voiceProfileId?: string
  /** @deprecated Not part of the hosted Agent Operation contract. */
  customAngle?: string
  /** @deprecated Not part of the hosted Agent Operation contract. */
  controls?: OutputControls
  /** @deprecated Use the account's saved source control. */
  sourceAttribution?: 'minimal' | 'prominent' | 'inline'
}

export interface GeneratedPost {
  id: string
  storyId: string
  platform: SocialPlatform
  content: string
  characterCount: number
  hashtags?: string[]
  slopScore?: number
  groundedFacts?: string[]
  voiceProfileId?: string
  createdAt: string
}

export interface GenerateFeedbackParams {
  generationId: string
  rating: 'positive' | 'negative'
  feedbackText?: string
  reason?: string
}

export interface GenerationFeedback {
  id: string
  generationId: string
  rating: 'positive' | 'negative'
  feedbackText?: string
  createdAt: string
}

export interface RoastParams {
  draftText: string
  platform?: SocialPlatform
  contextTimeframeHours?: number
}

export interface RoastResult {
  headlineVerdict: string
  roastScore: number // 0-100 (100 is most roasted / generic)
  critique: string
  actionableFixes: string[]
  rewrittenPost: string
  trendingContextUsed?: string[]
}

export interface VoiceProfile {
  id: string
  userId: string
  name: string
  description?: string
  samples: string[]
  keyPhrases?: string[]
  avoidPhrases?: string[]
  positions?: Record<string, string>
  tone?: string
  avoidWords?: string[]
  allowEmDashes?: boolean
  allowEmojis?: boolean
  allowHashtags?: boolean
  signOff?: string
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateVoiceProfileParams {
  name: string
  description?: string
  samples: string[]
  keyPhrases?: string[]
  avoidPhrases?: string[]
  positions?: Record<string, string>
  isDefault?: boolean
  tone?: string
  avoidWords?: string[]
  allowEmDashes?: boolean
  allowEmojis?: boolean
  allowHashtags?: boolean
  signOff?: string
}

export interface UpdateVoiceProfileParams {
  name?: string
  description?: string
  samples?: string[]
  keyPhrases?: string[]
  avoidPhrases?: string[]
  positions?: Record<string, string>
  isDefault?: boolean
  tone?: string
  avoidWords?: string[]
  allowEmDashes?: boolean
  allowEmojis?: boolean
  allowHashtags?: boolean
  signOff?: string
}

export interface Briefing {
  id: string
  date: string
  headline: string
  summary: string
  topStories: Story[]
  actionPoints: string[]
  createdAt: string
}

export interface BriefingListParams {
  limit?: number
  offset?: number
}

export interface EngineScanParams {
  forceRefresh?: boolean
  categories?: StoryCategory[]
}

export interface EngineScanResult {
  storiesScanned: number
  newStoriesAdded: number
  scannedAt: string
  topRelevanceStory?: Story
}

export interface CommunitySignal {
  platform: 'reddit' | 'hackernews' | 'github'
  title: string
  url: string
  score: number
  commentsCount: number
  detectedAt: string
}

export interface HealthStatus {
  service: string
  status: 'ok' | 'degraded' | 'down' | 'unknown'
  timestamp: string
  models: string[]
  hasFallback: boolean
  probed: boolean
  reason?: 'no_probe_yet' | 'probe_stale' | 'not_configured'
  lastProbe?: {
    at: string
    ageMinutes: number
    status: 'ok' | 'degraded' | 'down'
    models: Array<{ model: string; ok: boolean; reason?: string }>
  }
  mcpProtocolVersion?: string
}

export type AiHealthStatus = HealthStatus

export interface NewsjackClientOptions {
  /**
   * API Key for authentication (nj_ak_*)
   */
  apiKey?: string
  /**
   * Bearer OAuth token or custom token
   */
  authToken?: string
  /**
   * Base URL for the NewsJack API.
   * @default "https://newsjack.cc/api"
   */
  baseUrl?: string
  /**
   * Request timeout in milliseconds.
   * @default 30000 (30 seconds)
   */
  timeout?: number
  /**
   * Custom fetch implementation.
   */
  fetch?: typeof globalThis.fetch
  /**
   * Additional HTTP headers to send with every request.
   */
  headers?: Record<string, string>
}

export type AgentOperationName =
  | 'list_stories'
  | 'get_story'
  | 'generate_post'
  | 'generate_post_dry_run'
  | 'roast_post'
  | 'get_voice_profile'
  | 'set_voice_profile'
  | 'get_generation_config'
  | 'set_generation_config'
  | 'list_sources'
  | 'add_source'
  | 'remove_source'
  | 'toggle_source'
  | 'disable_global_source'
  | 'enable_global_source'
  | 'list_scheduled'
  | 'schedule_post'
  | 'cancel_scheduled'
  | 'export_to_tap'
  | 'get_usage_metrics'
  | 'get_service_health'

export interface AgentOperationDescriptor {
  name: AgentOperationName
  title?: string
  description: string
  inputSchema: {
    type: 'object'
    properties?: Record<string, unknown>
    required?: string[]
    [key: string]: unknown
  }
  annotations?: {
    title?: string
    readOnlyHint?: boolean
    destructiveHint?: boolean
    idempotentHint?: boolean
    openWorldHint?: boolean
  }
}

export interface AgentOperationResult<
  TStructured extends Record<string, unknown> = Record<string, unknown>,
> {
  content: Array<{
    type: 'text' | 'image' | 'resource'
    text?: string
    data?: string
    mimeType?: string
  }>
  structuredContent?: TStructured
  isError?: boolean
}

export interface McpJsonRpcResponse<TResult> {
  jsonrpc: '2.0'
  id?: string | number | null
  result?: TResult
  error?: {
    code: number
    message: string
    data?: unknown
  }
}
