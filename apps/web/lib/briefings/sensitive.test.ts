import { describe, expect, it } from 'vitest'
import { isDeathOrTragedy } from './sensitive'

// Real headlines from the feeds and the published briefings, December 2026.
describe('isDeathOrTragedy', () => {
  it.each([
    'The Beach Boys’ Al Jardine “taking some time off to pause and reflect” following Mike Love’s death',
    'Tributes paid after ‘American Pie’ legend Don McLean dies, aged 81: “A sublime talent”',
    'Music industry mourns Beach Boys member Mike Love - Nine.com.au',
    'Mike Love, Beach Boys Singer and Co-Founding Member, Dead at 85',
    'Berlin techno DJ and producer Jamaica Suk has died',
    'Frankie Valli’s Cause of Death Revealed',
    'Two dead and three hospitalised after attending Australian hardstyle festival',
    'Rihanna Shooting Suspect Used ChatGPT To Plan Attack, Testimony Says',
  ])('catches: %s', (title) => {
    expect(isDeathOrTragedy(title)).toBe(true)
  })

  it.each([
    'Royal Blood – ‘Dead Company’ review: Brighton riff lords flex their massive muscles',
    'Behind the curtain with RIP Magic: “If there was some kind of formula, it wouldn’t work”',
    'More Than 80% of Americans Want an AI Music ‘Kill Switch,’ UMG Research Finds',
    'This $50 synth just crashed Reverb’s 2026 bestsellers list',
    'The Killers – Somebody Told Me Solomun Remix',
    'Wise Music Group Sues Suno & Anthropic for Over $1B in Combined Statutory Damages',
    'Getty v Stability ruling could allow AI companies to “offshore” training, says BPI',
    'Glastonbury 2027 to contribute £1 ticket levy to LIVE Trust',
  ])('lets through: %s', (title) => {
    expect(isDeathOrTragedy(title)).toBe(false)
  })
})
