/**
 * Configuration for the ChatGPT app surface NewsJack exposes.
 *
 * Why this lives inside NewsJack rather than in a separate service: OpenAI will
 * not approve plugins that are pass-through intermediary software layers in
 * front of someone else's service, and a standalone proxy reads as exactly that
 * even sitting on our own domain. Serving `/apps/mcp` from this app makes the
 * endpoint first-party, with nothing in the middle.
 *
 * Commerce. NewsJack is a subscription product, and plugin policy forbids
 * promoting subscriptions, naming plan tiers, or linking to anything
 * transactional. The app may report that a feature is unavailable on the user's
 * current plan. It must never name a tier, suggest an upgrade, or point at a
 * checkout or upgrade page.
 */

export const APP_SERVER_NAME = 'newsjack-apps'
export const APP_SERVER_VERSION = '1.0.0'

/**
 * Negotiated version for the app surface. The underlying MCP server still
 * reports 2024-11-05; this layer declares a newer revision because the host's
 * auth flow expects it. Untested against a live host until developer mode runs.
 */
export const APP_PROTOCOL_VERSION = '2025-06-18'

export const RESOURCE_METADATA_URL = 'https://newsjack.cc/.well-known/oauth-protected-resource'

export const PRIVACY_URL = 'https://newsjack.cc/privacy'
export const TERMS_URL = 'https://newsjack.cc/terms'

/**
 * Nothing is fetched off-origin: the stylesheet and bridge are inlined by
 * renderWidget, so every domain list stays empty. Listing a domain we do not
 * use would be a needless review question.
 */
export const CSP = {
  connectDomains: [] as string[],
  resourceDomains: [] as string[],
  frameDomains: [] as string[],
}

export interface ToolUi {
  /** Widget file name in ./widgets.ts. */
  widget: string
  invoking: string
  invoked: string
}

/** Product name as it should appear in a message to the user. */
export const PRODUCT_NAME = 'NewsJack'

/**
 * Per-tool security overrides. Empty here because every NewsJack tool declares
 * its own requiredScopes, which the app layer reads. Products with an anonymous
 * tier use this to say so per tool.
 */
export const TOOL_SECURITY: Record<string, unknown[]> = {}

export const TOOL_UI: Record<string, ToolUi> = {
  list_stories: {
    widget: 'stories.html',
    invoking: 'Scanning industry sources...',
    invoked: 'Stories scored',
  },
  get_story: {
    widget: 'story.html',
    invoking: 'Opening the story...',
    invoked: 'Story loaded',
  },
  generate_post_dry_run: {
    widget: 'jack-draft.html',
    invoking: 'Drafting a Jack...',
    invoked: 'Draft ready',
  },
  list_scheduled: {
    widget: 'queue.html',
    invoking: 'Loading the queue...',
    invoked: 'Queue loaded',
  },
  get_usage_metrics: {
    widget: 'usage.html',
    invoking: 'Checking usage...',
    invoked: 'Usage ready',
  },
}

/**
 * Tools whose annotations must read as state-changing regardless of what the
 * registry says: they enqueue work or consume a metered allowance, and the
 * plugin guidelines count "run jobs" and "write logs" as non-read-only.
 */
export const FORCE_NOT_READ_ONLY = new Set(['roast_post', 'generate_post'])

/** Tools with no card on purpose. Publishing stays a considered act. */
export const CARD_LESS_TOOLS = new Set(['schedule_post'])

/** Keys stamped into tool-result _meta that must not reach the host. */
export const DROP_RESULT_META_KEYS = [] as string[]

export const INSTRUCTIONS =
  'NewsJack watches music industry news and turns it into posts the user can publish. ' +
  "Every tool needs the user's NewsJack account, so if a call comes back unauthorised, " +
  'stop and ask them to connect NewsJack. Typical flow: list_stories to find what is ' +
  'happening today, get_story for detail, generate_post_dry_run to preview a draft, ' +
  'roast_post to pressure-test it, then schedule_post only with explicit confirmation. ' +
  'Never schedule or publish without the user asking for it in that turn. ' +
  'export_to_tap hands material to Total Audio Promo, a different product, so only use it ' +
  'when the user asks for that. ' +
  'If a tool reports that a feature is not available on the current plan, say so once ' +
  'and stop. Do not describe plan tiers, do not prompt the user to buy anything, and do ' +
  'not point them at a purchase page.'

export const AUTH_HINT =
  'Ask the user to connect their NewsJack account, then retry. ' +
  'Do not retry the same call without a token.'

export const ERROR_HINT = 'Tell the user what NewsJack refused and why, then stop.'
