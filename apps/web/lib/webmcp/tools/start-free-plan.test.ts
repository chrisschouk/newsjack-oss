import { describe, expect, it, vi } from 'vitest'
import { signupPathFor, startFreePlanTool } from './start-free-plan'

const signal = new AbortController().signal

describe('start_free_plan', () => {
  it('is consequential and not read-only', () => {
    expect(startFreePlanTool(vi.fn()).annotations).toEqual({
      readOnlyHint: false,
      untrustedContentHint: false,
      consequentialHint: true,
    })
  })

  it('opens the sign-up form and creates, publishes and sends nothing itself', async () => {
    const navigate = vi.fn()
    const tool = startFreePlanTool(navigate)

    const result = (await tool.execute({}, { signal })) as {
      opened: string
      plan: { pricePerMonth: number; card: string }
      next: string
    }

    expect(navigate).toHaveBeenCalledWith('/signup')
    expect(result.opened).toBe('/signup')
    expect(result.plan).toMatchObject({ pricePerMonth: 0, card: 'none' })
    expect(result.next).toMatch(/Nothing else happens/)
    expect(tool.description).toMatch(/no card/)
    expect(tool.description).toMatch(/publishes nothing, and sends nothing/)
  })

  it('carries a safe in-app redirect and drops an unsafe one', () => {
    expect(signupPathFor({ redirect: '/dashboard/stories' })).toBe(
      '/signup?redirect=%2Fdashboard%2Fstories'
    )
    expect(signupPathFor({ redirect: 'https://evil.example' })).toBe(
      '/signup?redirect=%2Fdashboard'
    )
    expect(signupPathFor({ redirect: '//evil.example' })).toBe('/signup?redirect=%2Fdashboard')
    expect(signupPathFor({})).toBe('/signup')
  })
})
