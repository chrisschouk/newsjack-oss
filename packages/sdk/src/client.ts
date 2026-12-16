import { NewsjackApiError } from './errors'
import { BriefingsResource } from './resources/briefings'
import { AgentOperationsResource } from './resources/agent-operations'
import { EngineResource } from './resources/engine'
import { GenerateResource } from './resources/generate'
import { HealthResource } from './resources/health'
import { RoastResource } from './resources/roast'
import { StoriesResource } from './resources/stories'
import { VoiceProfilesResource } from './resources/voice-profiles'
import type { NewsjackClientOptions } from './types'

interface ResolvedClientOptions {
  baseUrl: string
  apiKey?: string
  authToken?: string
  timeout: number
  fetch?: typeof globalThis.fetch
  headers: Record<string, string>
}

function environmentValue(name: 'NEWSJACK_API_BASE' | 'NEWSJACK_API_KEY'): string | undefined {
  return typeof process === 'undefined' ? undefined : process.env?.[name]
}

function resolveOptions(options: NewsjackClientOptions): ResolvedClientOptions {
  return {
    baseUrl: (
      options.baseUrl ||
      environmentValue('NEWSJACK_API_BASE') ||
      'https://newsjack.cc/api'
    ).replace(/\/+$/, ''),
    apiKey: options.apiKey || environmentValue('NEWSJACK_API_KEY'),
    authToken: options.authToken,
    timeout: options.timeout ?? 30000,
    fetch: options.fetch,
    headers: options.headers || {},
  }
}

function applyAuthentication(headers: Headers, authToken?: string, apiKey?: string): void {
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`)
    return
  }
  if (apiKey) {
    headers.set('Authorization', `Bearer ${apiKey}`)
    headers.set('X-API-Key', apiKey)
  }
}

function buildHeaders(
  options: RequestInit,
  customHeaders: Record<string, string>,
  authToken?: string,
  apiKey?: string
): Headers {
  const headers = new Headers(options.headers || {})
  headers.set('Accept', 'application/json')
  if (options.body && typeof options.body === 'string')
    headers.set('Content-Type', 'application/json')
  for (const [key, value] of Object.entries(customHeaders)) headers.set(key, value)
  applyAuthentication(headers, authToken, apiKey)
  return headers
}

function requestController(externalSignal?: AbortSignal | null): AbortController {
  const controller = new AbortController()
  externalSignal?.addEventListener('abort', () => controller.abort())
  return controller
}

async function decodeResponse<T>(response: Response): Promise<T> {
  if (!response.ok) throw await NewsjackApiError.fromResponse(response)
  if (response.status === 204) return {} as T
  return (await response.json()) as T
}

function requestFailure(error: unknown, timeout: number): NewsjackApiError {
  if (error instanceof NewsjackApiError) return error
  if (error instanceof Error && error.name === 'AbortError') {
    return new NewsjackApiError({
      status: 408,
      code: 'REQUEST_TIMEOUT',
      message: `NewsJack request timed out after ${timeout}ms`,
      isRetryable: true,
    })
  }

  return new NewsjackApiError({
    status: 0,
    code: 'NETWORK_ERROR',
    message: error instanceof Error ? error.message : 'Network request failed',
    isRetryable: true,
    raw: error,
  })
}

export class NewsjackClient {
  readonly baseUrl: string
  readonly apiKey?: string
  readonly authToken?: string
  readonly timeout: number
  private readonly customFetch?: typeof globalThis.fetch
  private readonly customHeaders: Record<string, string>

  readonly stories: StoriesResource
  readonly agentOperations: AgentOperationsResource
  readonly generate: GenerateResource
  readonly roast: RoastResource
  readonly voiceProfiles: VoiceProfilesResource
  readonly briefings: BriefingsResource
  readonly engine: EngineResource
  readonly health: HealthResource

  constructor(options: NewsjackClientOptions = {}) {
    const resolved = resolveOptions(options)
    this.baseUrl = resolved.baseUrl
    this.apiKey = resolved.apiKey
    this.authToken = resolved.authToken
    this.timeout = resolved.timeout
    this.customFetch = resolved.fetch
    this.customHeaders = resolved.headers

    // Initialize sub-resources
    this.agentOperations = new AgentOperationsResource(this)
    this.stories = new StoriesResource(this)
    this.generate = new GenerateResource(this)
    this.roast = new RoastResource(this)
    this.voiceProfiles = new VoiceProfilesResource(this)
    this.briefings = new BriefingsResource(this)
    this.engine = new EngineResource(this)
    this.health = new HealthResource(this)
  }

  /**
   * Internal request dispatcher with auth headers and timeout control.
   */
  async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const fetcher = this.customFetch || globalThis.fetch
    if (!fetcher) throw new Error('No fetch implementation available in this environment.')

    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const url = `${this.baseUrl}${cleanPath}`
    const headers = buildHeaders(options, this.customHeaders, this.authToken, this.apiKey)
    const controller = requestController(options.signal)
    const timeoutId = setTimeout(() => controller.abort(), this.timeout)

    try {
      const response = await fetcher(url, {
        ...options,
        headers,
        signal: controller.signal,
      })
      return await decodeResponse<T>(response)
    } catch (error) {
      throw requestFailure(error, this.timeout)
    } finally {
      clearTimeout(timeoutId)
    }
  }
}
