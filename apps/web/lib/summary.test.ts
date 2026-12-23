import { describe, expect, it } from 'vitest'
import { cleanSummary, usefulSummary } from './summary'

describe('usefulSummary', () => {
  // The five blurbs in the 23 December 2026 briefing.
  it.each([
    [
      'SAULT Release Latest Surprise Album, Untitled (Courage)',
      'The post SAULT Release Latest Surprise Album, Untitled (Courage) appeared first on Stereogum .',
    ],
    [
      "Mariah Carey's 'All I Want For Christmas Is You' Makes History Once Again",
      "Mariah Carey's 'All I Want For Christmas Is You' Makes History Once Again 104.7 KISS FM Phoenix",
    ],
    [
      'Sky Ferreira Says She Was "Treated Like Garbage" Over \'Wuthering Heights\' Soundtrack',
      'Sky Ferreira Says She Was "Treated Like Garbage" Over \'Wuthering Heights\' Soundtrack Stereogum',
    ],
    [
      'AI Writes a Song in 5 Minutes: Which Music Industry Chain Jobs Are Being Replaced?',
      'AI Writes a Song in 5 Minutes: Which Music Industry Chain Jobs Are Being Replaced? 36Kr',
    ],
    [
      'The O2 and Music Venue Trust build on landmark partnership to support the future of grassroots music',
      'The O2 and Music Venue Trust build on landmark partnership to support the future of grassroots music Event Industry News',
    ],
  ])('is empty when it only repeats the headline: %s', (title, summary) => {
    expect(usefulSummary(title, summary)).toBe('')
  })

  it('keeps a summary that adds something', () => {
    const summary = 'The band play Brixton Academy in March, their first show since 2013.'
    expect(usefulSummary('Gallows reunite with Frank Carter', summary)).toBe(summary)
  })

  it('keeps a summary that opens with the headline and carries on', () => {
    const summary =
      'Gallows reunite with Frank Carter for two new singles, out in January, before a London show in March.'
    expect(usefulSummary('Gallows reunite with Frank Carter', summary)).toBe(summary)
  })

  it('compares headlines that are not in the Latin alphabet', () => {
    expect(usefulSummary('아시아경제 음악', '아시아경제 음악 뉴스')).toBe('')
    expect(usefulSummary('아시아경제 음악', '스포티파이가 새 요금제를 발표했다')).not.toBe('')
  })
})

describe('cleanSummary', () => {
  it('drops the WordPress footer and keeps the text before it', () => {
    const raw =
      '<p>Tickets go on sale Friday.</p><p>The post Tour News appeared first on DJ Mag.</p>'
    expect(cleanSummary(raw)).toBe('Tickets go on sale Friday.')
  })
})
