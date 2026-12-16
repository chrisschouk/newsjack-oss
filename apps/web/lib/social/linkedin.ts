/**
 * LinkedIn publishing.
 *
 * Why LinkedIn first: `w_member_social` is one of LinkedIn's Open Permissions,
 * granted the moment the "Share on LinkedIn" product is added to the app, with
 * no partner review to wait on. X went pay-per-use in February 2026 at $0.015
 * per post and $0.200 for a post containing a URL, and a newsjacking post
 * usually carries the link to the story it is reacting to, so who pays for X is
 * a commercial question rather than a coding one. This module deliberately does
 * only LinkedIn.
 *
 * Everything that can be a pure function is one, so the URL building, the post
 * body shape and the error mapping are tested without touching the network.
 * `publishPost`, `exchangeCode` and `refreshAccessToken` are the only parts
 * that make a request.
 */

import { siteUrl } from '../site'

const AUTHORIZE_URL = 'https://www.linkedin.com/oauth/v2/authorization'
const TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken'
const USERINFO_URL = 'https://api.linkedin.com/v2/userinfo'
const POSTS_URL = 'https://api.linkedin.com/rest/posts'

/**
 * The versioned API this code is written against, YYYYMM.
 *
 * Every /rest/ call must carry it. LinkedIn sunsets a version about a year
 * after release (202508 went on 17 Aug 2026), so this is a value to bump
 * deliberately after re-reading the changelog, not something to leave drifting
 * until a publish starts failing. Overridable without a deploy so a sunset can
 * be stepped past from Vercel settings while the code catches up.
 */
export const LINKEDIN_API_VERSION = process.env.LINKEDIN_API_VERSION || '202608'

/**
 * `w_member_social` posts on the member's behalf; `openid` and `profile` are
 * what return the person id we need as the post author. Nothing here reads the
 * member's feed, connections or messages.
 */
export const LINKEDIN_SCOPES = ['openid', 'profile', 'w_member_social'] as const

/** How close to expiry a token is refreshed rather than used. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000

export interface LinkedInConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
}

/** A publish that failed, with whether trying again could ever help. */
export class LinkedInError extends Error {
  readonly retryable: boolean
  readonly needsReconnect: boolean
  readonly status: number | null
  /**
   * What LinkedIn actually said, for the log rather than the screen.
   *
   * The friendly `message` is what the user reads. Keeping the provider's own
   * words separately is what was missing on 1 September 2026: every publish had
   * failed 422 and the branch that produced the message threw the response body
   * away, so production could report that LinkedIn had refused without anyone
   * being able to find out why.
   */
  readonly providerDetail: string | null

  constructor(
    message: string,
    opts: {
      retryable?: boolean
      needsReconnect?: boolean
      status?: number | null
      providerDetail?: string | null
    } = {}
  ) {
    super(message)
    this.name = 'LinkedInError'
    this.retryable = opts.retryable ?? false
    this.needsReconnect = opts.needsReconnect ?? false
    this.status = opts.status ?? null
    this.providerDetail = opts.providerDetail ?? null
  }
}

/** Reads the LinkedIn app credentials, or null when the app is not configured. */
export function loadLinkedInConfig(env: NodeJS.ProcessEnv = process.env): LinkedInConfig | null {
  const clientId = env.LINKEDIN_CLIENT_ID
  const clientSecret = env.LINKEDIN_CLIENT_SECRET
  const instanceUrl = siteUrl(env)

  if (!clientId || !clientSecret) return null

  return {
    clientId,
    clientSecret,
    redirectUri: `${instanceUrl}/api/social/linkedin/callback`,
  }
}

/**
 * The URL to send the user to.
 *
 * `state` is required, not optional: without it the callback cannot tell an
 * authorisation the user started from one an attacker did.
 */
export function buildAuthorizeUrl(config: LinkedInConfig, state: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
    scope: LINKEDIN_SCOPES.join(' '),
  })
  return `${AUTHORIZE_URL}?${params.toString()}`
}

export interface LinkedInTokens {
  accessToken: string
  refreshToken: string | null
  /** Absolute expiry, already converted from the API's relative seconds. */
  expiresAt: Date | null
  scopes: string[]
}

interface RawTokenResponse {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
  error?: string
  error_description?: string
}

/**
 * Un-escapes HTML entities in a message LinkedIn wrote.
 *
 * LinkedIn HTML-escapes its own error strings, so a genuinely useful message
 * arrives as `Scope &quot;openid&quot; is not authorized for your application`
 * and, rendered as text rather than markup, is shown to the user with the
 * entities intact. The escaping buys nothing here: these strings are only ever
 * put in a query string and rendered as React text, never as HTML.
 */
export function decodeProviderMessage(message: string): string {
  return (
    message
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      // Ampersand last, so `&amp;quot;` does not become a quote mark.
      .replace(/&amp;/g, '&')
  )
}

/** Turns LinkedIn's relative `expires_in` into an absolute time. */
export function parseTokenResponse(raw: RawTokenResponse, now: Date = new Date()): LinkedInTokens {
  if (raw.error || !raw.access_token) {
    throw new LinkedInError(
      decodeProviderMessage(
        raw.error_description || raw.error || 'LinkedIn returned no access token'
      ),
      { needsReconnect: true }
    )
  }

  return {
    accessToken: raw.access_token,
    refreshToken: raw.refresh_token ?? null,
    expiresAt:
      typeof raw.expires_in === 'number' ? new Date(now.getTime() + raw.expires_in * 1000) : null,
    scopes: raw.scope ? raw.scope.split(/[\s,]+/).filter(Boolean) : [],
  }
}

/** Swaps the callback's `code` for tokens. */
export async function exchangeCode(config: LinkedInConfig, code: string): Promise<LinkedInTokens> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  })

  const raw = (await res.json().catch(() => ({}))) as RawTokenResponse
  if (!res.ok) {
    throw new LinkedInError(
      raw.error_description || `LinkedIn token exchange failed (${res.status})`,
      { status: res.status, needsReconnect: true }
    )
  }
  return parseTokenResponse(raw)
}

/**
 * Trades a refresh token for a new access token.
 *
 * LinkedIn access tokens last 60 days and refresh tokens 365, so this runs
 * rarely. It still has to exist: without it a user who connected two months ago
 * silently stops being able to post.
 */
export async function refreshAccessToken(
  config: LinkedInConfig,
  refreshToken: string
): Promise<LinkedInTokens> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  })

  const raw = (await res.json().catch(() => ({}))) as RawTokenResponse
  if (!res.ok) {
    throw new LinkedInError(
      raw.error_description || `LinkedIn token refresh failed (${res.status})`,
      { status: res.status, needsReconnect: true }
    )
  }
  return parseTokenResponse(raw)
}

/** True when a token should be refreshed before use. */
export function needsRefresh(expiresAt: Date | null, now: Date = new Date()): boolean {
  if (!expiresAt) return false
  return expiresAt.getTime() - now.getTime() <= REFRESH_MARGIN_MS
}

export interface LinkedInMember {
  /** OpenID `sub`. The person URN is built from it. */
  id: string
  name: string | null
}

/** Fetches who the token belongs to, so we know the post's author. */
export async function fetchMember(accessToken: string): Promise<LinkedInMember> {
  const res = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!res.ok) {
    throw new LinkedInError(`Could not read the LinkedIn profile (${res.status})`, {
      status: res.status,
      needsReconnect: res.status === 401,
    })
  }

  const body = (await res.json()) as { sub?: string; name?: string }
  if (!body.sub) {
    throw new LinkedInError('LinkedIn returned a profile with no id', { needsReconnect: true })
  }

  return { id: body.sub, name: body.name ?? null }
}

/** `urn:li:person:<sub>`, the author field on every share. */
export function personUrn(providerAccountId: string): string {
  return `urn:li:person:${providerAccountId}`
}

/**
 * The first URL in a post, or null.
 *
 * LinkedIn renders a link preview only when the share declares itself an
 * ARTICLE with the URL in `media`. A post with a bare link in the text and
 * `shareMediaCategory: NONE` publishes fine and looks flat, which is the
 * difference between a post that gets clicked and one that does not.
 */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"')\]]+/)
  if (!match) return null
  // Trailing punctuation belongs to the sentence, not the URL.
  return match[0].replace(/[.,;:!?]+$/, '')
}

export interface PostBody {
  author: string
  commentary: string
  visibility: 'PUBLIC'
  distribution: {
    feedDistribution: 'MAIN_FEED'
    targetEntities: never[]
    thirdPartyDistributionChannels: never[]
  }
  lifecycleState: 'PUBLISHED'
  isReshareDisabledByAuthor: boolean
  content?: { article: { source: string; title: string } }
}

/**
 * The characters LinkedIn's "little text" format treats as markup.
 *
 * `commentary` is not a plain string: it is little text, the format that makes
 * `@[Name](urn:li:organization:1)` a mention and `{hashtag|\#|coding}` a tag.
 * An unescaped one of these is read as the start of an annotation that never
 * closes, and the post comes back 422 with no clue which character did it.
 */
const LITTLE_TEXT_RESERVED = /[\\|{}@[\]()<>#*_~]/g

/**
 * Escapes a post so LinkedIn renders it as the text we wrote.
 *
 * Every generated post is prose, never markup: we never want a mention or a
 * hashtag template, so the safe move is to escape the lot. A parenthesis is
 * common enough in a normal sentence that leaving this out is a publish that
 * fails on content nobody would look at twice.
 */
export function escapeLittleText(text: string): string {
  return text.replace(LITTLE_TEXT_RESERVED, (char) => `\\${char}`)
}

/** LinkedIn truncates beyond this; sending more is a FIELD_LENGTH_TOO_LONG. */
const ARTICLE_TITLE_MAX = 400

/**
 * Builds the Posts API payload.
 *
 * This is the versioned `/rest/posts` shape, not the legacy ugcPosts one. The
 * two are not similar: the text moves from
 * `specificContent['com.linkedin.ugc.ShareContent'].shareCommentary.text` to a
 * flat `commentary`, `visibility` goes from a wrapped union to a plain string,
 * and `distribution` becomes required. Sending the old body to the new endpoint
 * fails on MISSING_FIELD rather than doing something subtle.
 *
 * Visibility is always PUBLIC. A newsjack exists to be seen by people who are
 * not already connections, and a CONNECTIONS-only default would quietly halve
 * the reach the product is sold on.
 */
export function buildPost(params: {
  authorUrn: string
  text: string
  /**
   * The headline of the story being reacted to. Without one there is no
   * article card, because LinkedIn rejects a source-only article outright.
   */
  articleTitle?: string | null
}): PostBody {
  const url = extractFirstUrl(params.text)
  const title = params.articleTitle?.trim()

  const body: PostBody = {
    author: params.authorUrn,
    commentary: escapeLittleText(params.text),
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  }

  // `title` is required, not decorative. The Posts API deliberately does not
  // scrape the URL — "it introduces unpredictability in how a post will appear
  // when created by API partners" — so an article carrying only `source` is
  // semantically incomplete and comes back 422. That is what every publish
  // from NewsJack did until 1 September 2026.
  //
  // With no title to send, post text-only. The link is already in the
  // commentary, so it renders flat rather than as a card, and a flat post that
  // publishes beats a rich one that does not.
  if (url && title) {
    body.content = { article: { source: url, title: title.slice(0, ARTICLE_TITLE_MAX) } }
  }

  return body
}

/** The public URL of a share, from the id LinkedIn returns. */
export function shareUrlFromId(postId: string): string {
  return `https://www.linkedin.com/feed/update/${postId}/`
}

/**
 * Maps a failed publish to something a user can act on.
 *
 * A bare "Publish failed" tells nobody whether to wait, reconnect, or shorten
 * the post, and this is the same problem `describeAiError` solves for model
 * calls.
 */
export function describeLinkedInError(status: number, body: string): LinkedInError {
  // Carried on every branch, never only the fallback one. A friendly message
  // the user can act on and a provider message an engineer can act on are two
  // different jobs, and dropping the second is what made the 422 unreadable.
  const providerDetail = body ? decodeProviderMessage(body).slice(0, 500) : null

  if (status === 401) {
    return new LinkedInError(
      'LinkedIn rejected the connection. Reconnect the account in Settings and try again.',
      { status, needsReconnect: true, providerDetail }
    )
  }
  if (status === 403) {
    return new LinkedInError(
      'LinkedIn refused the post. The connection may be missing permission to post on your behalf; reconnect the account.',
      { status, needsReconnect: true, providerDetail }
    )
  }
  if (status === 422) {
    return new LinkedInError(
      'LinkedIn rejected the content of this post. Editing it and publishing again usually clears it.',
      { status, providerDetail }
    )
  }
  if (status === 429) {
    return new LinkedInError(
      'LinkedIn is rate limiting this account (150 posts a day). Try again later.',
      { status, retryable: true, providerDetail }
    )
  }
  if (status >= 500) {
    return new LinkedInError('LinkedIn is having trouble. Waiting and trying again should work.', {
      status,
      retryable: true,
      providerDetail,
    })
  }
  return new LinkedInError(
    `LinkedIn rejected the post (${status})${providerDetail ? `: ${providerDetail.slice(0, 200)}` : ''}`,
    { status, providerDetail }
  )
}

export interface PublishResult {
  postId: string
  url: string
}

/** Publishes one post and returns where it landed. */
export async function publishPost(params: {
  accessToken: string
  authorUrn: string
  text: string
  articleTitle?: string | null
}): Promise<PublishResult> {
  const res = await fetch(POSTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      // Both are required on every /rest/ call. Omitting LinkedIn-Version is
      // answered with a 400 that does not name the missing header.
      'X-Restli-Protocol-Version': '2.0.0',
      'LinkedIn-Version': LINKEDIN_API_VERSION,
    },
    body: JSON.stringify(
      buildPost({
        authorUrn: params.authorUrn,
        text: params.text,
        articleTitle: params.articleTitle,
      })
    ),
  })

  if (!res.ok) {
    throw describeLinkedInError(res.status, await res.text().catch(() => ''))
  }

  // The id comes back in a header, not the body.
  const postId = res.headers.get('x-restli-id') || res.headers.get('X-RestLi-Id')
  if (!postId) {
    // The post exists at this point, so this is not a failure to retry: doing
    // so would post it twice.
    throw new LinkedInError(
      'LinkedIn accepted the post but returned no id, so the link to it is unknown. Check your profile before publishing again.',
      { status: res.status }
    )
  }

  return { postId, url: shareUrlFromId(postId) }
}
