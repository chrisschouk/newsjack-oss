import { describe, it, expect } from 'vitest'
import { dueLabel, fromLondonInputValue, toLondonInputValue } from './due-label'

// 1 September 2026, midday UTC. British Summer Time, so London is UTC+1 and
// every fixture below would read an hour earlier if the zone were ignored.
const NOW = new Date('2026-09-01T12:00:00Z')

describe('dueLabel', () => {
  it('names today and tomorrow rather than dating them', () => {
    expect(dueLabel('scheduled', '2026-09-01T16:00:00Z', NOW)).toBe('Due 17:00 today')
    expect(dueLabel('scheduled', '2026-09-02T08:30:00Z', NOW)).toBe('Due 09:30 tomorrow')
  })

  it('dates anything further out', () => {
    expect(dueLabel('scheduled', '2026-09-04T08:30:00Z', NOW)).toBe('Due 09:30, 4 Sept')
  })

  it('reads the clock in London, not the server zone', () => {
    // 23:30 UTC on the 1st is 00:30 on the 2nd in BST, so this is tomorrow.
    expect(dueLabel('scheduled', '2026-09-01T23:30:00Z', NOW)).toBe('Due 00:30 tomorrow')
  })

  it('says nothing for a status with no live promise', () => {
    // A cancelled post can keep its old timestamp. A card claiming a send that
    // will not happen is worse than a card saying nothing.
    expect(dueLabel('draft', '2026-09-02T08:30:00Z', NOW)).toBeNull()
    expect(dueLabel('posted', '2026-09-02T08:30:00Z', NOW)).toBeNull()
    expect(dueLabel('failed', '2026-09-02T08:30:00Z', NOW)).toBeNull()
  })

  it('states the time a ready post has been waiting since', () => {
    // 'ready' is the state the scheduler exists to produce, and the one the
    // library could never show.
    expect(dueLabel('ready', '2026-09-01T06:00:00Z', NOW)).toBe('Due 07:00 today')
  })

  it('says nothing when there is no time or the time is nonsense', () => {
    expect(dueLabel('scheduled', null, NOW)).toBeNull()
    expect(dueLabel('scheduled', 'next tuesday', NOW)).toBeNull()
  })
})

describe('the input field speaks London, both ways', () => {
  it('shows the London wall clock, not the UTC one', () => {
    // British Summer Time. Slicing toISOString() here would show 16:00 and the
    // user would set a send an hour early for two thirds of the year.
    expect(toLondonInputValue('2026-09-01T16:00:00Z')).toBe('2026-09-01T17:00')
    // Same instant maths in winter, when London is UTC.
    expect(toLondonInputValue('2026-12-01T16:00:00Z')).toBe('2026-12-01T16:00')
  })

  it('reads a London wall clock back to the instant it names', () => {
    expect(fromLondonInputValue('2026-09-01T17:00')).toBe('2026-09-01T16:00:00.000Z')
    expect(fromLondonInputValue('2026-12-01T16:00')).toBe('2026-12-01T16:00:00.000Z')
  })

  it('round-trips across the October clock change', () => {
    // BST ends at 02:00 on 25 October 2026. 00:30 that morning is still BST;
    // 03:00 is GMT. A single-pass offset gets one of these wrong.
    for (const wall of ['2026-10-25T00:30', '2026-10-25T03:00', '2026-03-29T03:00']) {
      const iso = fromLondonInputValue(wall)
      expect(iso, wall).not.toBeNull()
      expect(toLondonInputValue(iso), wall).toBe(wall)
    }
  })

  it('survives the hour that does not exist', () => {
    // Clocks jump 01:00 to 02:00 on 29 March 2026, so 01:30 is not a real
    // London time. It must still resolve to some instant rather than throwing
    // or saving an Invalid Date.
    const iso = fromLondonInputValue('2026-03-29T01:30')
    expect(iso).not.toBeNull()
    expect(Number.isNaN(new Date(iso!).getTime())).toBe(false)
  })

  it('refuses anything that is not a datetime-local value', () => {
    expect(fromLondonInputValue('')).toBeNull()
    expect(fromLondonInputValue('tomorrow')).toBeNull()
    expect(fromLondonInputValue('2026-09-01')).toBeNull()
    expect(toLondonInputValue(null)).toBe('')
    expect(toLondonInputValue('not a date')).toBe('')
  })
})
