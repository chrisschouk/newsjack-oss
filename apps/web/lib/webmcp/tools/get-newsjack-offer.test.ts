import { describe, expect, it } from 'vitest'
import { PRICING_TIERS } from '@/lib/landing-copy'
import { getNewsjackOfferTool, newsjackOffer } from './get-newsjack-offer'

describe('get_newsjack_offer', () => {
  it('quotes the plans the homepage prints, in GBP, with Free at £0 for one Jack a day', () => {
    const offer = newsjackOffer()
    expect(offer.plans.currency).toBe('GBP')
    expect(offer.plans.tiers.map((t) => [t.name, t.pricePerMonth])).toEqual(
      PRICING_TIERS.map((t) => [t.name, Number(t.price)])
    )
    expect(offer.plans.tiers.map((t) => [t.name, t.pricePerMonth])).toEqual([
      ['Free', 0],
      ['Creator', 9],
      ['Pro', 29],
      ['Agency', 79],
    ])
    expect(offer.plans.free).toMatch(/one Jack a day/)
    expect(offer.plans.free).toMatch(/No card/)
  })

  it('says what a Jack is and when the briefing is ready', () => {
    const offer = newsjackOffer()
    expect(offer.jack.definition).toMatch(/^A Jack is the post NewsJack drafts/)
    expect(offer.briefing.readyBy).toMatch(/^07:30/)
  })

  it('says publishing waits for a person and sends nothing on their behalf', () => {
    expect(newsjackOffer().publishing).toMatch(/presses Publish/)
    expect(newsjackOffer().publishing).toMatch(/nothing is sent/)
  })

  it('is read-only and takes no arguments', async () => {
    const tool = getNewsjackOfferTool()
    expect(tool.name).toBe('get_newsjack_offer')
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: false,
      consequentialHint: false,
    })
    expect(tool.inputSchema).toEqual({ type: 'object', properties: {} })
    const result = (await tool.execute({}, { signal: new AbortController().signal })) as {
      name: string
    }
    expect(result.name).toBe('NewsJack')
  })
})
