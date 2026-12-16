/**
 * Content for /newsjacking/examples, the page that targets "newsjacking
 * examples" and "music news hooks". Each entry is a kind of story that
 * recurs in the music trade press and the angle it supports. The real events
 * named in `recent` are public record; nothing here claims a NewsJack user
 * ran the campaign.
 */

export interface NewsHookExample {
  id: string
  hook: string
  /** What the story usually looks like when it breaks. */
  story: string
  /** A real, checkable instance of the hook, where one helps. */
  recent?: string
  /** Who has standing to comment. */
  suits: string
  /** One angle, written the way you would brief it. */
  angle: string
  /** The usual way it goes wrong. */
  risk: string
}

export const NEWS_HOOK_EXAMPLES: NewsHookExample[] = [
  {
    id: 'streaming-policy',
    hook: 'A streaming platform changes its rules',
    story:
      'A royalty threshold, a new label for AI tracks, a change to how editorial playlists take pitches.',
    recent:
      'Spotify stopped paying royalties on tracks under 1,000 streams a year from early 2024.',
    suits: 'Independent artists, distributors, labels with long-tail catalogues.',
    angle:
      'Work out what the change means for one real release you handle and post the number. "Of our 40 catalogue tracks, 11 fall under the new threshold" is a post people share; "this is bad for artists" is one they scroll past.',
    risk: 'Restating the press release a day after everyone else has.',
  },
  {
    id: 'royalty-ruling',
    hook: 'A royalty or copyright ruling',
    story:
      'A court decision, a rate-setting tribunal or a collecting society changing how it splits money.',
    suits: 'Managers, publishers, sync agents, music lawyers.',
    angle:
      'Explain who gets paid differently on Monday and what someone in your position should check this week. Practical beats outraged.',
    risk: 'Getting the legal detail wrong. Link the judgment or the society notice, and say where you are unsure.',
  },
  {
    id: 'festival-lineup',
    hook: 'A festival line-up drops',
    story:
      'Headliners announced, the inevitable row about gender balance or the lack of new acts on the bill.',
    suits: 'Agents, venues, promoters, artists on or off the bill.',
    angle:
      'Count something nobody else has counted (first-time acts, acts from your city, acts under a certain monthly listener figure) and post the count with the source.',
    risk: 'Moaning about who is missing without a number to back it.',
  },
  {
    id: 'awards-shortlist',
    hook: 'An awards shortlist or nomination list',
    story: 'The Mercury Prize shortlist, the BRITs nominations, the Ivors, the AIM Awards.',
    suits: 'Labels and PRs with a nominee, journalists, independent retailers.',
    angle:
      'If you have a nominee, share the moment the team found out rather than the press shot. If you do not, pick the outside bet and say why in two lines.',
    risk: 'Congratulating everyone. It reads as filler and nobody remembers it.',
  },
  {
    id: 'grassroots-venues',
    hook: 'Grassroots venue closures',
    story:
      'A venue announces it is closing, or the Music Venue Trust publishes its annual figures.',
    suits: 'Venues, promoters, touring artists, local councils and MPs.',
    angle:
      'Tell the story of one gig at that room that mattered to an artist you work with, then point to the one thing readers can do this week, whether that is a ticket or a petition.',
    risk: 'Using someone else’s closure to sell your own show.',
  },
  {
    id: 'viral-resurgence',
    hook: 'An old song goes viral',
    story: 'A catalogue track resurfaces through a TV sync, a film or a short-video trend.',
    recent:
      'Kate Bush’s "Running Up That Hill" reached number one in the UK in 2022, 37 years after release, after it featured in Stranger Things.',
    suits: 'Sync agents, catalogue labels, music supervisors, playlist curators.',
    angle:
      'Explain how the placement happened and how long the lift lasts in your experience. Sync people rarely get to say this in public, so it stands out.',
    risk: 'Claiming credit for a placement you did not make.',
  },
  {
    id: 'ai-music',
    hook: 'An AI music story',
    story:
      'A label sues an AI company, an AI track charts, a platform changes how it labels generated audio.',
    suits: 'Music-tech founders, labels, producers, rights organisations.',
    angle:
      'Say what you have actually seen in your own inbox or catalogue this month. First-hand evidence is rare in this story and it gets picked up.',
    risk: 'A hot take with no experience behind it. Everybody has one of those.',
  },
  {
    id: 'ticketing',
    hook: 'A ticketing row',
    story: 'Dynamic pricing, bot resale, a government consultation on secondary ticketing.',
    recent:
      'Dynamic pricing on Oasis reunion tickets in 2024 led to an investigation by the Competition and Markets Authority.',
    suits: 'Promoters, venues, managers, fan-facing artists.',
    angle:
      'Show the price structure on a show you put on and explain the choice. Transparency is the angle nobody else in the row is offering.',
    risk: 'Defending the indefensible on behalf of someone else’s show.',
  },
  {
    id: 'chart-milestone',
    hook: 'A chart record or milestone',
    story:
      'The fastest-selling album of the year, a record run at number one, an independent release breaking the top ten.',
    suits: 'Independent labels, retailers, chart-watchers, radio pluggers.',
    angle:
      'Explain what had to go right for that number: the pre-order campaign, the vinyl variants, the radio add. The mechanics are the interesting part to people in the trade.',
    risk: 'Chart trivia with no point of view.',
  },
  {
    id: 'calendar-moment',
    hook: 'A date you can see coming',
    story:
      'Record Store Day, Independent Venue Week, the anniversary of a landmark album, the first day of festival season.',
    suits: 'Everyone, because you can plan the post in advance.',
    angle:
      'Prepare the post a week early and attach it to something only you have, such as a photo from the original session or a sales figure from your shop.',
    risk: 'Posting the same "happy Record Store Day" graphic as every other account.',
  },
]

export const EXAMPLES_FAQ = [
  {
    question: 'What is a newsjacking example in music?',
    answer:
      'A post, pitch or press line that responds to a music news story while people are still reading about it, with a take only you could give. A label posting how many of its catalogue tracks fall under a new streaming royalty threshold, the day the change is announced, is one.',
  },
  {
    question: 'How quickly do you need to respond?',
    answer:
      'For a breaking story, the same day and ideally the same morning. Trade stories peak within hours and the second wave of commentary is crowded. Predictable dates such as awards shortlists and Record Store Day let you prepare a week ahead.',
  },
  {
    question: 'Can a news hook go in a music press release?',
    answer:
      'Yes, when the link is real. A press release that ties a release to a story journalists are already covering gives them a reason to write about it this week. Name the story in the first paragraph and keep the link honest.',
  },
] as const
