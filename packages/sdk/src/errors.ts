/**
 * Structured API errors for the NewsJack SDK.
 */

export interface NewsjackErrorDetails {
  status: number
  code: string
  message: string
  isRetryable?: boolean
  providerReason?: string
  logDetail?: string
  raw?: unknown
}

type ErrorBody = Record<string, unknown>

function asObject(value: unknown): ErrorBody {
  return value && typeof value === 'object' ? (value as ErrorBody) : {}
}

async function readErrorBody(response: Response): Promise<ErrorBody> {
  let text = ''
  try {
    text = await response.text()
  } catch {
    return {}
  }
  if (!text.trim()) return {}

  try {
    return asObject(JSON.parse(text))
  } catch {
    return { message: text }
  }
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.length > 0)
}

export class NewsjackApiError extends Error {
  readonly status: number
  readonly code: string
  readonly isRetryable: boolean
  readonly providerReason?: string
  readonly logDetail?: string
  readonly raw?: unknown

  constructor(details: NewsjackErrorDetails) {
    super(details.message)
    this.name = 'NewsjackApiError'
    this.status = details.status
    this.code = details.code
    this.isRetryable = details.isRetryable ?? (details.status === 429 || details.status === 503)
    this.providerReason = details.providerReason
    this.logDetail = details.logDetail
    this.raw = details.raw

    // Maintain proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, NewsjackApiError)
    }
  }

  /**
   * Factory method to construct a NewsjackApiError from an HTTP Response.
   */
  static async fromResponse(response: Response): Promise<NewsjackApiError> {
    const status = response.status
    const body = await readErrorBody(response)
    const nestedError = asObject(body.error)
    const message =
      firstString(nestedError.message, body.error, body.message, body.clientMessage) ??
      `NewsJack API request failed with status ${status}`
    const code = firstString(nestedError.code, body.code) ?? `HTTP_${status}`
    const providerReason = firstString(body.reason, body.providerReason)
    const logDetail = firstString(body.logDetail)

    return new NewsjackApiError({
      status,
      code,
      message,
      isRetryable: status === 429 || status === 503 || body.isRetryable === true,
      providerReason,
      logDetail,
      raw: body,
    })
  }
}
