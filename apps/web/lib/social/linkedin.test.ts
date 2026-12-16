import { describe, it, expect } from 'vitest'
import {
  buildAuthorizeUrl,
  buildPost,
  describeLinkedInError,
  extractFirstUrl,
  LINKEDIN_API_VERSION,
  LINKEDIN_SCOPES,
  decodeProviderMessage,
  loadLinkedInConfig,
  needsRefresh,
  parseTokenResponse,
  personUrn,
  shareUrlFromId,
  LinkedInError,
} from './linkedin'

const CONFIG = {
  clientId: 'client-123',
  clientSecret: 'secret-456',
  redirectUri: 'https://newsjack.cc/api/social/linkedin/callback',
}

describe('loadLinkedInConfig', () => {
  it('returns null when the app is not configured', () => {
    expect(loadLinkedInConfig({} as unknown as NodeJS.ProcessEnv)).toBeNull()
    expect(loadLinkedInConfig({ LINKEDIN_CLIENT_ID: 'a' } as unknown as NodeJS.ProcessEnv)).toBeNull()
  })

  it('derives the redirect URI from the site URL without doubling the slash', () => {
    const config = loadLinkedInConfig({
      LINKEDIN_CLIENT_ID: 'a',
      LINKEDIN_CLIENT_SECRET: 'b',
      NEXT_PUBLIC_SITE_URL: 'https://newsjack.cc/',
    } as unknown as NodeJS.ProcessEnv)
    expect(config?.redirectUri).toBe('https://newsjack.cc/api/social/linkedin/callback')
  })
})

describe('buildAuthorizeUrl', () => {
  it('asks for exactly the scopes we need and no more', () => {
    const url = new URL(buildAuthorizeUrl(CONFIG, 'state-abc'))
    const scopes = (url.searchParams.get('scope') ?? '').split(' ')
    expect(scopes).toEqual(['openid', 'profile', 'w_member_social'])
    // No LinkedIn read scope, so nothing here can reach the member's feed,
    // connections or messages. They all start r_ (r_liteprofile, r_emailaddress,
    // r_member_social); w_member_social merely contains those two characters.
    expect(scopes.filter((s) => s.startsWith('r_'))).toEqual([])
  })

  it('carries the state through, since the callback has nothing else to check', () => {
    const url = new URL(buildAuthorizeUrl(CONFIG, 'state-abc'))
    expect(url.searchParams.get('state')).toBe('state-abc')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('client_id')).toBe('client-123')
  })

  it('never puts the client secret in a URL the user visits', () => {
    expect(buildAuthorizeUrl(CONFIG, 'state-abc')).not.toContain('secret-456')
  })

  it('keeps w_member_social in the scope list', () => {
    // Dropping it still authenticates and then fails at the first publish.
    expect(LINKEDIN_SCOPES).toContain('w_member_social')
  })
})

describe('parseTokenResponse', () => {
  it('converts relative expiry into an absolute time', () => {
    const now = new Date('2026-08-30T12:00:00Z')
    const tokens = parseTokenResponse(
      { access_token: 'tok', expires_in: 5184000, scope: 'openid profile w_member_social' },
      now
    )
    expect(tokens.expiresAt?.toISOString()).toBe('2026-10-29T12:00:00.000Z')
    expect(tokens.scopes).toEqual(['openid', 'profile', 'w_member_social'])
  })

  it('treats a response with no token as a failure worth reconnecting for', () => {
    expect(() => parseTokenResponse({ error: 'invalid_grant' })).toThrow(LinkedInError)
    try {
      parseTokenResponse({ error: 'invalid_grant', error_description: 'code expired' })
    } catch (err) {
      expect((err as LinkedInError).needsReconnect).toBe(true)
      expect((err as Error).message).toBe('code expired')
    }
  })

  it('survives a response with no expiry rather than inventing one', () => {
    expect(parseTokenResponse({ access_token: 'tok' }).expiresAt).toBeNull()
  })
})

describe('needsRefresh', () => {
  const now = new Date('2026-08-30T12:00:00Z')

  it('refreshes inside the margin, so a token cannot die mid-publish', () => {
    expect(needsRefresh(new Date('2026-08-30T12:02:00Z'), now)).toBe(true)
  })

  it('leaves a token with real time left alone', () => {
    expect(needsRefresh(new Date('2026-10-29T12:00:00Z'), now)).toBe(false)
  })

  it('treats an already-expired token as needing a refresh', () => {
    expect(needsRefresh(new Date('2026-08-29T12:00:00Z'), now)).toBe(true)
  })

  it('does not refresh when there is no expiry to go on', () => {
    expect(needsRefresh(null, now)).toBe(false)
  })
})

describe('extractFirstUrl', () => {
  it('finds the story link in a normal jack', () => {
    expect(
      extractFirstUrl('Spotify opened its playlist tools today. Source: MBW, https://mbw.com/story')
    ).toBe('https://mbw.com/story')
  })

  it('leaves the full stop with the sentence', () => {
    expect(extractFirstUrl('Read it at https://example.com/piece.')).toBe(
      'https://example.com/piece'
    )
  })

  it('returns null for a post with no link', () => {
    expect(extractFirstUrl('No link in this one at all.')).toBeNull()
  })

  it('takes the first link when a post carries two', () => {
    expect(extractFirstUrl('See https://one.com and https://two.com')).toBe('https://one.com')
  })
})

describe('buildPost', () => {
  const authorUrn = 'urn:li:person:abc123'

  it('uses the versioned Posts API shape, not the legacy ugcPosts one', () => {
    // /v2/ugcPosts is legacy and Marketing 202508 sunset on 17 Aug 2026. The two
    // bodies are not similar: sending the old one to /rest/posts fails on
    // MISSING_FIELD rather than doing something subtle, so this pins the shape.
    const body = buildPost({ authorUrn, text: 'A take.' })
    expect(body.commentary).toBe('A take.')
    expect(body.visibility).toBe('PUBLIC')
    expect(body.lifecycleState).toBe('PUBLISHED')
    expect(body).not.toHaveProperty('specificContent')
    expect(body.author).toBe(authorUrn)
  })

  it('always sends the distribution block the API requires', () => {
    // Omitting it is a 400 MISSING_FIELD, and it has no sensible default.
    const body = buildPost({ authorUrn, text: 'Anything' })
    expect(body.distribution).toEqual({
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    })
  })

  it('sends a plain post with no article content', () => {
    expect(buildPost({ authorUrn, text: 'A take with no link.' }).content).toBeUndefined()
  })

  it('attaches the story link as article content so it is not bare text', () => {
    const body = buildPost({
      authorUrn,
      text: 'Story: https://mbw.com/x',
      articleTitle: 'Vinyl outsold CDs again',
    })
    expect(body.content).toEqual({
      article: { source: 'https://mbw.com/x', title: 'Vinyl outsold CDs again' },
    })
  })

  it('posts text-only rather than sending an article with no title', () => {
    // The Posts API does not scrape the URL, so an article carrying only a
    // source is semantically incomplete and comes back 422. Every publish
    // NewsJack attempted before 1 September 2026 failed on exactly this.
    const body = buildPost({ authorUrn, text: 'Story: https://mbw.com/x' })
    expect(body.content).toBeUndefined()
  })

  it('escapes the characters little text treats as markup', () => {
    // `commentary` is little text, the format in which `@[Name](urn)` is a
    // mention and `{hashtag|\#|x}` is a tag. A bare parenthesis opens an
    // annotation that never closes, and LinkedIn answers 422.
    const body = buildPost({ authorUrn, text: 'Omni (the band) reissued #Deluxe' })
    expect(body.commentary).toBe('Omni \\(the band\\) reissued \\#Deluxe')
  })

  it('leaves ordinary prose untouched', () => {
    const text = "Ten years on, a deluxe reissue is usually a label cashing in."
    expect(buildPost({ authorUrn, text }).commentary).toBe(text)
  })

  it('keeps the full text in commentary even when a link is attached', () => {
    // The link lives in both places on purpose: `content.article` renders the
    // card, `commentary` is what the reader actually reads.
    const text = 'Vinyl outsold CDs again. https://mbw.com/x'
    expect(buildPost({ authorUrn, text }).commentary).toBe(text)
  })

  it('posts publicly, not to connections only', () => {
    expect(buildPost({ authorUrn, text: 'Anything' }).visibility).toBe('PUBLIC')
  })
})

describe('LINKEDIN_API_VERSION', () => {
  it('is a YYYYMM version LinkedIn will accept', () => {
    // Every /rest/ call carries it, and a malformed one is a 400 that does not
    // say which header is wrong.
    expect(LINKEDIN_API_VERSION).toMatch(/^\d{6}$/)
  })

  it('is not an already-sunset version', () => {
    // 202508 was sunset on 17 Aug 2026. LinkedIn retires a version roughly a
    // year after release, so this is a floor rather than a guarantee.
    expect(Number(LINKEDIN_API_VERSION)).toBeGreaterThan(202508)
  })
})

describe('personUrn and shareUrlFromId', () => {
  it('builds the author URN LinkedIn expects', () => {
    expect(personUrn('abc123')).toBe('urn:li:person:abc123')
  })

  it('builds a link to the published share', () => {
    expect(shareUrlFromId('urn:li:share:7123')).toBe(
      'https://www.linkedin.com/feed/update/urn:li:share:7123/'
    )
  })
})

describe('describeLinkedInError', () => {
  it('tells a reconnect apart from a wait', () => {
    expect(describeLinkedInError(401, '').needsReconnect).toBe(true)
    expect(describeLinkedInError(403, '').needsReconnect).toBe(true)
    expect(describeLinkedInError(429, '').retryable).toBe(true)
    expect(describeLinkedInError(503, '').retryable).toBe(true)
  })

  it('does not tell someone to wait when waiting cannot help', () => {
    expect(describeLinkedInError(422, '').retryable).toBe(false)
    expect(describeLinkedInError(400, '').retryable).toBe(false)
  })

  it('mentions the daily cap on a rate limit, so the number is not a mystery', () => {
    expect(describeLinkedInError(429, '').message).toContain('150')
  })

  it('truncates whatever the platform sent back', () => {
    const long = 'x'.repeat(1000)
    expect(describeLinkedInError(400, long).message.length).toBeLessThan(300)
  })
})

describe('decodeProviderMessage', () => {
  it('makes an escaped LinkedIn error readable', () => {
    // Verbatim from the consent redirect when the app has Share on LinkedIn
    // but not Sign In with LinkedIn using OpenID Connect. Rendered as React
    // text, the entities were shown to the user as-is.
    expect(
      decodeProviderMessage('Scope &quot;openid&quot; is not authorized for your application')
    ).toBe('Scope "openid" is not authorized for your application')
  })

  it('leaves a message we wrote ourselves alone', () => {
    const ours = 'That connection link was not one this browser started.'
    expect(decodeProviderMessage(ours)).toBe(ours)
  })

  it('does not turn a double-escaped ampersand into a quote mark', () => {
    // &amp; is decoded last for this reason: decoding it first would leave
    // `&quot;` behind for the quote rule to eat.
    expect(decodeProviderMessage('&amp;quot;')).toBe('&quot;')
  })

  it('handles the other entities LinkedIn uses', () => {
    expect(decodeProviderMessage('a &lt;b&gt; &#39;c&#39; &amp; d')).toBe("a <b> 'c' & d")
  })
})
