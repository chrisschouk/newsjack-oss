/**
 * The WebMCP surface NewsJack relies on, typed from the spec rather than a
 * package: Chrome ships `document.modelContext` behind an origin trial from
 * Chrome 149 and `lib.dom` has no entry for it yet.
 *
 * Spec: https://webmachinelearning.github.io/webmcp/
 * Chrome: https://developer.chrome.com/docs/ai/webmcp/imperative-api
 *
 * Two things the shape enforces on purpose:
 *
 * - `RegisterToolOptions` has no `exposedTo`. The spec lets a tool be exposed
 *   to other origins; nothing here ever is. TAP, SpotCheck and Podflow are
 *   sibling brands, not the same product, and each registers its own tools on
 *   its own origin. Same-origin only is the spec default, so leaving the field
 *   out is how the rule stays true without a review catching it.
 * - `execute` receives the browser's `signal`. A tool that fetches passes it
 *   through so an agent cancelling mid-call does not leave a request running.
 */

export interface ToolAnnotations {
  /** Reads state and changes nothing. Search, lookups, explanations. */
  readOnlyHint?: boolean
  /**
   * The output carries text the site did not write: feed items, a person's
   * draft, anything a model should treat as data rather than instruction.
   */
  untrustedContentHint?: boolean
  /**
   * Doing it has a real-world or hard-to-undo effect, so the browser may ask
   * the person first. Saving into an account, scheduling, publishing.
   */
  consequentialHint?: boolean
}

export interface ToolExecuteOptions {
  signal: AbortSignal
}

export type ToolInput = Record<string, unknown>

export interface ModelContextTool {
  /** ASCII letters, digits, `_`, `-` and `.`, at most 128 characters. */
  name: string
  title?: string
  description: string
  inputSchema?: Record<string, unknown>
  annotations?: ToolAnnotations
  /** The return value is JSON-serialised by the browser. */
  execute: (input: ToolInput, options: ToolExecuteOptions) => Promise<unknown>
}

export interface RegisterToolOptions {
  /** Aborting it unregisters the tool. */
  signal?: AbortSignal
}

export interface RegisteredToolSummary {
  name: string
  title?: string
  description: string
  inputSchema?: string
  origin?: string
  annotations?: ToolAnnotations
}

export interface ModelContext extends EventTarget {
  registerTool(tool: ModelContextTool, options?: RegisterToolOptions): Promise<void>
  getTools(): Promise<RegisteredToolSummary[]>
}

type WithModelContext = { modelContext?: unknown }

function hasRegisterTool(candidate: unknown): candidate is ModelContext {
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    typeof (candidate as ModelContext).registerTool === 'function'
  )
}

/**
 * The page's ModelContext, or null where the browser has none.
 *
 * Null on the server, in insecure contexts (the API is `SecureContext` only),
 * and in every browser without WebMCP, which today is every browser except a
 * Chrome with the origin-trial token or `chrome://flags/#enable-webmcp-testing`.
 * Callers treat null as "do nothing", so the app behaves identically with the
 * feature absent.
 *
 * The spec hangs it off `document`. Chrome 148, the stable release the day this
 * was written, still exposed the same `registerTool` on `navigator`, so that is
 * accepted as a fallback for local testing; it is checked second so a browser
 * shipping both gets the spec surface.
 */
export function getModelContext(): ModelContext | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null
  if (window.isSecureContext === false) return null
  const onDocument = (document as Document & WithModelContext).modelContext
  if (hasRegisterTool(onDocument)) return onDocument
  const onNavigator = (navigator as Navigator & WithModelContext).modelContext
  return hasRegisterTool(onNavigator) ? onNavigator : null
}
