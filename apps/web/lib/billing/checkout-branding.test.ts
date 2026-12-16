import { describe, expect, it } from 'vitest'
import { checkoutBranding, isBrandingRejection, NEWSJACK_RED } from './checkout-branding'

describe('checkoutBranding', () => {
  it('names NewsJack and uses the site red, font and corners', () => {
    expect(checkoutBranding({})).toMatchObject({
      display_name: 'NewsJack',
      button_color: NEWSJACK_RED,
      font_family: 'inter',
      border_style: 'rounded',
      logo: { type: 'url', url: 'https://newsjack.cc/brand/newsjack-logo.png' },
    })
  })

  it('prefers uploaded Stripe files when they are configured', () => {
    const branding = checkoutBranding({
      STRIPE_NEWSJACK_LOGO_FILE: 'file_logo',
      STRIPE_NEWSJACK_ICON_FILE: 'file_icon',
    })
    expect(branding.logo).toEqual({ type: 'file', file: 'file_logo' })
    expect(branding.icon).toEqual({ type: 'file', file: 'file_icon' })
  })
})

describe('isBrandingRejection', () => {
  it('recognises only a Stripe refusal of the branding block', () => {
    expect(
      isBrandingRejection({ type: 'StripeInvalidRequestError', param: 'branding_settings[logo]' })
    ).toBe(true)
    expect(isBrandingRejection({ type: 'StripeInvalidRequestError', param: 'line_items' })).toBe(
      false
    )
    expect(isBrandingRejection({ type: 'StripeCardError', param: 'branding_settings' })).toBe(false)
    expect(isBrandingRejection(null)).toBe(false)
  })
})
