/**
 * Roast calibration dataset.
 *
 * Five hand-scored newsjacking drafts spanning the quality spectrum, each
 * paired with a RECORDED model response (what the roast model returned for that
 * draft) and an expected `[min, max]` band per craft dimension plus the derived
 * overall.
 *
 * The bands are deliberately loose — they exist to catch DRIFT in the scorer's
 * deterministic post-processing (clamping, rounding, the weighted aggregate),
 * not to pin the model to an exact number. `roast-calibration.test.ts` feeds
 * each recorded response through the real scorer path (`runRoast`, with the LLM
 * stubbed at the boundary) and asserts every score lands inside its band.
 *
 * When the model itself is re-tuned, refresh `modelResponse` from a live run and
 * widen/retighten the bands to match — that is the intended maintenance loop.
 */

import type { RoastPlatform } from './roast'

export type ScoreRange = readonly [min: number, max: number]

/** A raw roast model response, before the scorer's deterministic clamping. */
export interface RecordedModelResponse {
  overall_score: number
  scores: {
    hook: { score: number; comment: string }
    brevity: { score: number; comment: string }
    platform_fit: { score: number; comment: string }
    voice: { score: number; comment: string }
    trend_timeliness: { score: number; comment: string }
  }
  timeliness: {
    status: 'fresh' | 'late' | 'off-cycle'
    matched_story: string | null
    peaking_story: string | null
    comment: string
  }
  verdict: string
  rewrite: string
}

export interface CalibrationCase {
  /** Stable identifier for the case, used in test names. */
  id: string
  /** One-line description of what this draft represents. */
  label: string
  platform: RoastPlatform
  post: string
  /** What the roast model returned for this draft on a representative run. */
  modelResponse: RecordedModelResponse
  /** Expected post-processed bands. Drift outside these fails the suite. */
  expected: {
    hook: ScoreRange
    brevity: ScoreRange
    platform_fit: ScoreRange
    voice: ScoreRange
    trend_timeliness: ScoreRange
    overall: ScoreRange
  }
}

export const CALIBRATION_CASES: readonly CalibrationCase[] = [
  {
    id: 'strong-live-newsjack',
    label: 'Sharp insider take riding a story inside the window',
    platform: 'twitter',
    post: "Spotify just cut its podcast team the week after bragging about podcast growth on the earnings call. If you're an indie podcaster, this is your opening: the playlists nobody's curating now are the ones you pitch on Monday.",
    modelResponse: {
      overall_score: 88,
      scores: {
        hook: {
          score: 9,
          comment: 'The contradiction lands in the first line and earns the next.',
        },
        brevity: { score: 8, comment: 'Tight for Twitter, one idea, no padding.' },
        platform_fit: { score: 9, comment: 'Reads as a standalone hook, no hashtag clutter.' },
        voice: { score: 9, comment: 'A clear point of view a reader could argue with.' },
        trend_timeliness: { score: 9, comment: 'Directly on the freshest story in the feed.' },
      },
      timeliness: {
        status: 'fresh',
        matched_story: 'Spotify cuts podcast division',
        peaking_story: null,
        comment: 'Plenty of runway on this angle for the next day.',
      },
      verdict: 'Genuinely strong — specific, timely, and it has a spine. Ship it.',
      rewrite:
        "Spotify cut its podcast team days after bragging about podcast growth. Indie podcasters: the playlists nobody's curating now are yours to pitch Monday.",
    },
    expected: {
      hook: [8, 10],
      brevity: [6, 10],
      platform_fit: [7, 10],
      voice: [7, 10],
      trend_timeliness: [7, 10],
      overall: [80, 95],
    },
  },
  {
    id: 'corporate-press-release',
    label: 'Press-release voice, no angle, no urgency',
    platform: 'linkedin',
    post: 'We are thrilled to announce that our company continues to be a leader in innovative audio solutions. Our team works tirelessly to deliver best-in-class experiences for all of our valued partners and stakeholders across the ecosystem.',
    modelResponse: {
      overall_score: 34,
      scores: {
        hook: {
          score: 3,
          comment: 'Throat-clearing corporate boilerplate; nothing earns the next line.',
        },
        brevity: { score: 5, comment: 'Not long, but every word is filler.' },
        platform_fit: { score: 6, comment: 'Formatted fine for LinkedIn, but says nothing.' },
        voice: { score: 2, comment: 'Reads like a press release, not a person.' },
        trend_timeliness: { score: 4, comment: 'No connection to anything moving in the feed.' },
      },
      timeliness: {
        status: 'off-cycle',
        matched_story: null,
        peaking_story: 'Spotify cuts podcast division',
        comment: 'Not riding anything — could hang this on the Spotify cuts instead.',
      },
      verdict: 'This is a press release wearing a LinkedIn costume. Pick a fight or pick a story.',
      rewrite:
        "Everyone's calling themselves a leader in audio this week. Here's the one call we got wrong last quarter — and what it taught us.",
    },
    expected: {
      hook: [1, 5],
      brevity: [3, 7],
      platform_fit: [4, 8],
      voice: [0, 4],
      trend_timeliness: [2, 6],
      overall: [26, 46],
    },
  },
  {
    id: 'well-crafted-but-late',
    label: 'Well-crafted post that missed the news window',
    platform: 'twitter',
    post: 'Three weeks on from the vinyl pressing-plant fire, the delays are finally hitting release schedules. Indie labels planning Q4 drops should lock their pressing slots now before the backlog gets worse.',
    modelResponse: {
      overall_score: 65,
      scores: {
        hook: { score: 8, comment: 'Concrete and specific, pulls you in.' },
        brevity: { score: 8, comment: 'Clean single idea, well-sized for Twitter.' },
        platform_fit: { score: 8, comment: 'Works as a standalone tweet.' },
        voice: { score: 7, comment: 'Has a useful point of view for the target reader.' },
        trend_timeliness: {
          score: 3,
          comment: 'Three weeks late — the window on this has largely closed.',
        },
      },
      timeliness: {
        status: 'late',
        matched_story: 'Vinyl pressing plant fire disrupts supply',
        peaking_story: 'Q4 vinyl backlog warnings',
        comment: 'The original story has cooled; pivot to the live backlog angle.',
      },
      verdict: 'Good craft, wrong clock. The writing is fine — the timing is three weeks stale.',
      rewrite:
        'The vinyl backlog nobody planned for is now eating Q4 release dates. Indie labels: lock your pressing slots this week, not next.',
    },
    expected: {
      hook: [6, 10],
      brevity: [6, 10],
      platform_fit: [6, 10],
      voice: [5, 9],
      trend_timeliness: [1, 5],
      overall: [55, 74],
    },
  },
  {
    id: 'rambling-long-form',
    label: 'Has a voice but buried under rambling length',
    platform: 'linkedin',
    post: "So I've been thinking a lot lately about the state of the music industry and where things are heading, and honestly there's just so much to unpack here that I barely know where to start, but I guess the thing that keeps coming back to me again and again is how streaming has fundamentally changed everything about how artists build careers, and it's not all bad but it's not all good either, and there are so many nuances that people miss when they talk about this stuff online, so let me try to walk through some of my thoughts on this even though it's going to take a while and I apologise in advance for the length of this post.",
    modelResponse: {
      overall_score: 56,
      scores: {
        hook: { score: 6, comment: 'A real thought is in here, but the opening buries it.' },
        brevity: { score: 2, comment: 'One 100-word sentence; the fold is wasted on hedging.' },
        platform_fit: {
          score: 5,
          comment: 'LinkedIn tolerates length, but not this much throat-clearing.',
        },
        voice: {
          score: 7,
          comment: 'Genuinely sounds like a person with a view — just an unedited one.',
        },
        trend_timeliness: {
          score: 6,
          comment: 'Evergreen framing; not tied to a live story but not stale.',
        },
      },
      timeliness: {
        status: 'off-cycle',
        matched_story: null,
        peaking_story: 'Streaming payout model changes',
        comment: 'Could anchor this to the live payout-model story for urgency.',
      },
      verdict:
        "There's a decent post trapped inside a diary entry. Cut the first 80 words and start at the argument.",
      rewrite:
        'Streaming didn’t kill the music career — it moved the goalposts. Here’s the one shift most artists still get wrong.',
    },
    expected: {
      hook: [4, 8],
      brevity: [0, 4],
      platform_fit: [3, 7],
      voice: [5, 9],
      trend_timeliness: [4, 8],
      overall: [46, 66],
    },
  },
  {
    id: 'generic-evergreen-tip',
    label: 'Generic evergreen tip with no news hook',
    platform: 'twitter',
    post: 'Consistency is key when building your audience. Keep posting regularly, engage with your followers, and stay authentic. Success takes time, so be patient and trust the process!',
    modelResponse: {
      overall_score: 38,
      scores: {
        hook: { score: 4, comment: 'A take anyone could have; nothing only an insider would say.' },
        brevity: { score: 7, comment: 'Short enough, but generic short.' },
        platform_fit: { score: 6, comment: 'Fits Twitter mechanically.' },
        voice: { score: 4, comment: 'Motivational-poster voice, no real point of view.' },
        trend_timeliness: { score: 1, comment: 'Completely off-cycle; not riding any story.' },
      },
      timeliness: {
        status: 'off-cycle',
        matched_story: null,
        peaking_story: 'Spotify cuts podcast division',
        comment: 'Nothing timely here — attach it to a live story or skip it.',
      },
      verdict: 'This is a fortune cookie, not a newsjack. Give me a fight, a fact, or a story.',
      rewrite:
        '“Stay consistent” is what people say when they’ve got nothing timely to add. Here’s the one thing this week’s Spotify cuts actually change for you.',
    },
    expected: {
      hook: [2, 6],
      brevity: [5, 9],
      platform_fit: [4, 8],
      voice: [2, 6],
      trend_timeliness: [0, 3],
      overall: [30, 48],
    },
  },
] as const
