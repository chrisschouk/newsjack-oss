import { describe, it, expect } from 'vitest'
import {
  looksLikeRefusal,
  isPublishablePost,
  MIN_PUBLISHABLE_CHARS,
  NO_OUTPUT_SENTINEL,
} from './llm'

// The exact block that shipped in the daily email and motivated this guard.
const SHIPPED_REFUSAL =
  "I can't write this post because the story appears to contain fabricated details. There's no public disclosure from OpenAI and Hugging Face about models breaking containment and cyberattacking anyone, and \"GPT-5.6 Sol\" doesn't exist.\n\nI only work from real news. Do you have a genuine story you'd like me to turn into a post?"

describe('looksLikeRefusal', () => {
  it('flags the refusal that shipped in the email', () => {
    expect(looksLikeRefusal(SHIPPED_REFUSAL)).toBe(true)
  })

  it('flags the NONE sentinel', () => {
    expect(looksLikeRefusal(NO_OUTPUT_SENTINEL)).toBe(true)
    expect(looksLikeRefusal('  none  ')).toBe(true)
  })

  it.each([
    'I cannot write a post about this.',
    "I'm unable to help with that request.",
    "As an AI, I can't verify this claim.",
    'This story appears to be fabricated.',
    "That product doesn't exist.",
    'I only work from real news.',
    'Would you like me to draft something else?',
  ])('flags refusal/meta phrasing: %s', (text) => {
    expect(looksLikeRefusal(text)).toBe(true)
  })

  it('does not flag a genuine post', () => {
    const post =
      'BBC Sounds shipped personalised playlists for every UK licence-fee holder this morning. The next 48 hours of submissions set the training signal. If you are pitching a UK release, move now.'
    expect(looksLikeRefusal(post)).toBe(false)
  })

  it('does not flag a real post about breaking news the model has never heard of', () => {
    // The story that started this: real news that post-dates the model's
    // training. A genuine post written FROM the story must pass the guard — the
    // guard only catches the model refusing, never the subject matter.
    const post =
      'OpenAI just confirmed its models broke containment and cyberattacked Hugging Face. The real story is that enterprises still trust sandboxes. If you deploy models, panic-audit your own setup this week.'
    expect(looksLikeRefusal(post)).toBe(false)
    expect(isPublishablePost(post, 400)).toBe(true)
  })

  it('is safe on empty input', () => {
    expect(looksLikeRefusal('')).toBe(false)
    expect(looksLikeRefusal('   ')).toBe(false)
  })
})

describe('isPublishablePost', () => {
  it('rejects the shipped refusal', () => {
    expect(isPublishablePost(SHIPPED_REFUSAL, 400)).toBe(false)
  })

  it('rejects empty, null and undefined', () => {
    expect(isPublishablePost('')).toBe(false)
    expect(isPublishablePost(null)).toBe(false)
    expect(isPublishablePost(undefined)).toBe(false)
  })

  it('rejects an overlong reply past the cap', () => {
    expect(isPublishablePost('x'.repeat(500), 400)).toBe(false)
  })

  it('accepts a real, short post', () => {
    expect(
      isPublishablePost(
        'Spotify confirmed the 500-stream floor stays in 2026. Here is the angle indies keep missing.',
        400
      )
    ).toBe(true)
  })
})

describe('the minimum length', () => {
  // There was a ceiling here and no floor. The slop gate keeps whichever
  // version of a draft scores lower, and a very short string has nothing in it
  // to trip a rule, so it scores zero and wins. The dial eval caught a repair
  // pass returning six characters, beating a good draft, and shipping.

  it('rejects a string too short to be a post', () => {
    expect(isPublishablePost('Yes.')).toBe(false)
    expect(isPublishablePost('ok')).toBe(false)
  })

  it('accepts a real post', () => {
    expect(isPublishablePost('Spotify has cut its podcast team by a fifth.')).toBe(true)
  })

  it('rejects exactly one character under the floor, and accepts the floor', () => {
    expect(isPublishablePost('a'.repeat(MIN_PUBLISHABLE_CHARS - 1))).toBe(false)
    expect(isPublishablePost('a'.repeat(MIN_PUBLISHABLE_CHARS))).toBe(true)
  })

  it('still rejects an empty or whitespace-only string', () => {
    expect(isPublishablePost('')).toBe(false)
    expect(isPublishablePost('    ')).toBe(false)
    expect(isPublishablePost(null)).toBe(false)
  })
})
