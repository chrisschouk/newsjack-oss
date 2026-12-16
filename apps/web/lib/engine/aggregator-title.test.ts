import { describe, expect, it } from 'vitest'
import { publisherTitle } from './aggregator-title'

describe('publisherTitle', () => {
  it('drops the publisher suffix Google News appends', () => {
    expect(
      publisherTitle(
        'Gotye sues Doechii for $10million over alleged unauthorised sample - NME',
        'NME'
      )
    ).toBe('Gotye sues Doechii for $10million over alleged unauthorised sample')
  })

  it('handles a publisher named by its web address', () => {
    expect(
      publisherTitle(
        'Podcast ad spend rises - www.podcastnewsdaily.com',
        'www.podcastnewsdaily.com'
      )
    ).toBe('Podcast ad spend rises')
  })

  it('drops a social post that quotes an article', () => {
    expect(
      publisherTitle('Gotye is suing Doechii. READ: https://example.com - Facebook', 'Facebook')
    ).toBeNull()
    expect(publisherTitle('Watch the trailer - YouTube', 'YouTube')).toBeNull()
  })

  it('leaves a title alone when no publisher is named or the suffix differs', () => {
    expect(publisherTitle('Faith No More - Live at Brixton', null)).toBe(
      'Faith No More - Live at Brixton'
    )
    expect(publisherTitle('Faith No More announce a show', 'Consequence')).toBe(
      'Faith No More announce a show'
    )
  })

  it('never empties a title that is only the publisher', () => {
    expect(publisherTitle(' - NME', 'NME')).toBe(' - NME')
  })
})
