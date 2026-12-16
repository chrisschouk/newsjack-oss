import { describe, expect, it } from 'vitest'
import { headlineStems, headlineText, sameStory } from './same-story'

const same = (a: string, b: string) => sameStory(headlineStems(a), headlineStems(b))

describe('headlineText', () => {
  it('drops the publisher suffix Google News adds and any links', () => {
    expect(headlineText('Cuts could be hitting the BBC - NME')).toBe(
      'Cuts could be hitting the BBC'
    )
    expect(headlineText('Gotye sued Doechii. https://example.com/a?b=c - Facebook')).toBe(
      'Gotye sued Doechii.'
    )
  })
})

describe('sameStory', () => {
  // Headlines from production stories, 9 to 13 December 2026.
  it.each([
    [
      'Gotye sues Doechii for $10m, claiming uncleared sampling in Anxiety',
      'Gotye sues Doechii over ‘Anxiety,’ claims she never cleared ‘Somebody That I Used to Know’',
    ],
    [
      'Cuts could be hitting the BBC – but what will it mean for new music?',
      'Cuts could be hitting the BBC – but what will it mean for new music? - NME',
    ],
    [
      'Mariah Carey Wins $600K Legal Bill From Accuser Who Sued Her Over ‘All I Want for Christmas',
      "Mariah Carey wins attorneys' fees in 'All I Want for Christmas Is You' case",
    ],
    [
      'DistroKid hits back at UMG with filing seeking lawsuit dismissal',
      'DistroKid Seeks Dismissal of UMG Lawsuit',
    ],
    [
      'Inflation Raises Radio’s FCC Fees For 2027',
      'FCC Raises Radio Application Fees Across the Board for Inflation',
    ],
  ])('joins rewrites of one story: %s', (a, b) => {
    expect(same(a, b)).toBe(true)
  })

  it.each([
    [
      'Lynyrd Skynyrd and Foreigner Announce 2027 US Tour',
      'Stewart Copeland Announces “Police Deranged” 2027 Orchestral Tour',
    ],
    [
      'Beck Announces 2027 North American Tour',
      'Ronnie Wood Announces First-Ever North American Solo Tour',
    ],
    [
      'Music Video Company Vevo Shutting Down in 2027',
      "'War Thunder' Forum, Famous for Leaking Government Secrets, Is Shutting Down",
    ],
    [
      'Mariah Carey Awarded Nearly $600K In Christmas Song Copyright Lawsuit',
      'Universal Music Group and Temasek to form $800m joint venture',
    ],
  ])('keeps different stories apart: %s', (a, b) => {
    expect(same(a, b)).toBe(false)
  })

  it('keeps two stories about the same song apart', () => {
    expect(
      same(
        'Mariah Carey’s ‘All I Want for Christmas Is You’ Back at No. 1 on Hot 100 for 23rd Week',
        'Mariah Carey Wins $600K Legal Bill From Accuser Who Sued Her Over ‘All I Want for Christmas'
      )
    ).toBe(false)
  })

  it('never matches an empty headline', () => {
    expect(same('', 'Gotye sues Doechii')).toBe(false)
  })
})
