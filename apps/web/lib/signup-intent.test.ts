import { describe, expect, it } from 'vitest'
import {
  briefingSignupHref,
  intentRedirect,
  readSignupIntent,
  signupHeading,
} from './signup-intent'

describe('readSignupIntent', () => {
  it('reads the briefing offer from the roast page', () => {
    const intent = readSignupIntent(briefingSignupHref('music').split('?')[1] + '&src=chatgpt')
    expect(intent).toEqual({
      plan: null,
      cycle: 'monthly',
      briefing: true,
      industry: 'music',
      source: 'chatgpt',
    })
    expect(intentRedirect(intent)).toBe('/welcome?industry=music')
    expect(signupHeading(intent).title).toBe("Get tomorrow's Music briefing")
  })

  it('reads a paid plan and says where the visitor is going next', () => {
    const intent = readSignupIntent('?plan=pro')
    expect(intent.plan).toBe('pro')
    expect(intentRedirect(intent)).toBeNull()
    expect(signupHeading(intent).title).toBe('Create your account for Pro')
    expect(signupHeading(readSignupIntent('?plan=pro&billing=annual')).lede).toMatch(/^£290 a year/)
  })

  it('ignores values it does not recognise', () => {
    expect(readSignupIntent('?plan=gold&industry=crypto&src=bing&intent=x')).toEqual({
      plan: null,
      cycle: 'monthly',
      briefing: false,
      industry: null,
      source: null,
    })
  })
})
