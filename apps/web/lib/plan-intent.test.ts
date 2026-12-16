import { describe, expect, it } from 'vitest'
import { billingPath, parsePlan, planCtaHref, readPlanChoice } from './plan-intent'
import { safeRedirect } from './safe-redirect'

function redirectOf(href: string): string {
  return safeRedirect(new URLSearchParams(href.split('?')[1]).get('redirect'))
}

describe('plan intent', () => {
  it('sends a paid choice through sign-up to that plan on the billing page', () => {
    const href = planCtaHref('Creator')
    expect(href).toBe('/signup?plan=creator&redirect=%2Fdashboard%2Fbilling%3Fplan%3Dcreator')
    expect(redirectOf(href)).toBe(billingPath('creator'))
  })

  it('carries an annual choice for Creator and Pro', () => {
    const href = planCtaHref('Pro', 'annual')
    expect(href).toContain('billing=annual')
    expect(redirectOf(href)).toBe('/dashboard/billing?plan=pro&billing=annual')
  })

  it('sends Agency to checkout too, monthly only', () => {
    expect(redirectOf(planCtaHref('Agency', 'annual'))).toBe('/dashboard/billing?plan=agency')
  })

  it('keeps free on plain sign-up', () => {
    expect(planCtaHref('Free')).toBe('/signup')
  })

  it('accepts only paid plans and known cycles', () => {
    expect(parsePlan('PRO')).toBe('pro')
    expect(parsePlan('agency')).toBe('agency')
    expect(parsePlan('free')).toBeNull()
    expect(readPlanChoice('?plan=creator&billing=annual')).toEqual({
      plan: 'creator',
      cycle: 'annual',
    })
    expect(readPlanChoice('?plan=agency&billing=annual')).toEqual({
      plan: 'agency',
      cycle: 'monthly',
    })
    expect(readPlanChoice('?billing=annual')).toEqual({ plan: null, cycle: 'monthly' })
  })
})
