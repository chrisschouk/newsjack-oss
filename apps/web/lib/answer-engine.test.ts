import { describe, expect, it } from 'vitest'
import { detectAnswerEngine, isAnswerEngineId } from './answer-engine'

describe('detectAnswerEngine', () => {
  it.each([
    ['https://chatgpt.com/', 'chatgpt'],
    ['https://chat.openai.com/c/abc', 'chatgpt'],
    ['https://www.perplexity.ai/search?q=newsjacking', 'perplexity'],
    ['https://gemini.google.com/app', 'gemini'],
    ['https://copilot.microsoft.com/', 'copilot'],
    ['https://claude.ai/chat/1', 'claude'],
  ])('reads %s as %s', (referrer, engine) => {
    expect(detectAnswerEngine({ referrer })).toMatchObject({ engine, via: 'referrer' })
  })

  it('falls back to the utm_source ChatGPT appends when the referrer is stripped', () => {
    expect(detectAnswerEngine({ referrer: '', search: '?utm_source=chatgpt.com' })).toEqual({
      engine: 'chatgpt',
      label: 'ChatGPT',
      via: 'utm',
    })
  })

  it('accepts the src parameter the site passes between its own pages', () => {
    expect(detectAnswerEngine({ search: '?src=perplexity' })).toMatchObject({
      engine: 'perplexity',
    })
  })

  it('ignores lookalike hosts and ordinary referrers', () => {
    expect(detectAnswerEngine({ referrer: 'https://notchatgpt.com/' })).toBeNull()
    expect(detectAnswerEngine({ referrer: 'https://claude.ai.evil.example/' })).toBeNull()
    expect(detectAnswerEngine({ referrer: 'https://www.google.com/' })).toBeNull()
    expect(
      detectAnswerEngine({ referrer: 'not a url', search: '?utm_source=newsletter' })
    ).toBeNull()
  })

  it('prefers the referrer when both are present', () => {
    expect(
      detectAnswerEngine({ referrer: 'https://claude.ai/', search: '?utm_source=chatgpt.com' })
    ).toMatchObject({ engine: 'claude', via: 'referrer' })
  })
})

describe('isAnswerEngineId', () => {
  it('accepts only known engines', () => {
    expect(isAnswerEngineId('gemini')).toBe(true)
    expect(isAnswerEngineId('bing')).toBe(false)
    expect(isAnswerEngineId(undefined)).toBe(false)
  })
})

import { parseArrivalReport } from './answer-engine'

describe('parseArrivalReport', () => {
  it('keeps only the engine, the signal and a bare path', () => {
    expect(
      parseArrivalReport({
        engine: 'chatgpt',
        via: 'utm',
        landingPath: '/roast?post=my+private+draft#x',
        email: 'someone@example.com',
      })
    ).toEqual({ engine: 'chatgpt', via: 'utm', landingPath: '/roast' })
  })

  it('refuses unknown engines, signals and absolute URLs', () => {
    expect(parseArrivalReport({ engine: 'bing', via: 'utm', landingPath: '/' })).toBeNull()
    expect(parseArrivalReport({ engine: 'claude', via: 'ad', landingPath: '/' })).toBeNull()
    expect(
      parseArrivalReport({ engine: 'claude', via: 'referrer', landingPath: 'https://x.example' })
    ).toBeNull()
    expect(parseArrivalReport(null)).toBeNull()
  })
})

import { isInternalReferrer, withSource } from './answer-engine'

describe('withSource', () => {
  it('appends src without disturbing existing params or the hash', () => {
    expect(withSource('/signup', 'chatgpt')).toBe('/signup?src=chatgpt')
    expect(withSource('/roast?post=x', 'claude')).toBe('/roast?post=x&src=claude')
    expect(withSource('/pricing#faq', 'gemini')).toBe('/pricing?src=gemini#faq')
    expect(withSource('/signup', null)).toBe('/signup')
  })
})

describe('isInternalReferrer', () => {
  it('recognises our own pages only', () => {
    expect(isInternalReferrer('https://newsjack.cc/roast', 'https://newsjack.cc')).toBe(true)
    expect(isInternalReferrer('https://chatgpt.com/', 'https://newsjack.cc')).toBe(false)
    expect(isInternalReferrer('', 'https://newsjack.cc')).toBe(false)
  })
})
