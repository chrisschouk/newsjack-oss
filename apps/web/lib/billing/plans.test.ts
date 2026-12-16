import { describe, expect, it } from 'vitest'
import {
  annualOnSale,
  annualSaving,
  chargeLine,
  parseCycle,
  planForPrice,
  priceIdFor,
  type PriceIds,
} from './plans'
import { PRICING_TIERS } from '../landing-copy'

const ids: PriceIds = {
  monthly: { creator: 'price_cm', pro: 'price_pm', agency: 'price_am' },
  annual: { creator: 'price_ca', pro: 'price_pa' },
}

describe('billing plans', () => {
  it('charges the price for the chosen cycle and refuses one not on sale', () => {
    expect(priceIdFor(ids, 'creator', 'annual')).toBe('price_ca')
    expect(priceIdFor(ids, 'agency', 'annual')).toBeNull()
    expect(priceIdFor({ ...ids, annual: {} }, 'pro', 'annual')).toBeNull()
    expect(priceIdFor(ids, 'agency', 'monthly')).toBe('price_am')
  })

  it('hides the annual switch until both annual prices exist', () => {
    expect(annualOnSale(ids)).toBe(true)
    expect(annualOnSale({ ...ids, annual: { creator: 'price_ca' } })).toBe(false)
  })

  it('maps a price back to its plan, and ignores prices from other products', () => {
    expect(planForPrice(ids, 'price_pa')).toEqual({ tier: 'pro', cycle: 'annual' })
    expect(planForPrice(ids, 'price_am')).toEqual({ tier: 'agency', cycle: 'monthly' })
    expect(planForPrice(ids, 'price_tap_release_pack')).toBeNull()
  })

  it('states the annual prices Chris approved, two months free', () => {
    expect(chargeLine('creator', 'annual')).toBe('£90 a year')
    expect(chargeLine('pro', 'annual')).toBe('£290 a year')
    expect(chargeLine('agency', 'annual')).toBe('£79 a month')
    expect(annualSaving('creator')).toBe(2)
    expect(annualSaving('pro')).toBe(2)
  })

  it('agrees with the monthly prices the pages print', () => {
    for (const tier of PRICING_TIERS.filter((t) => t.price !== '0')) {
      const key = tier.name.toLowerCase() as 'creator' | 'pro' | 'agency'
      expect(chargeLine(key, 'monthly')).toBe(`£${tier.price} a month`)
    }
  })

  it('reads anything but annual as monthly', () => {
    expect(parseCycle('annual')).toBe('annual')
    expect(parseCycle('yearly')).toBe('monthly')
  })
})

import { displayPrice } from './plans'

describe('displayPrice', () => {
  it('prints annual where it exists and monthly everywhere else', () => {
    expect(displayPrice('Creator', '9', 'annual')).toEqual({
      amount: '£90',
      unit: '/year',
      note: '2 months free',
    })
    expect(displayPrice('Agency', '79', 'annual')).toEqual({
      amount: '£79',
      unit: '/month',
      note: null,
    })
    expect(displayPrice('Free', '0', 'annual').amount).toBe('Free')
  })
})
