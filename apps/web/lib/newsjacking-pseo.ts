/**
 * Programmatic SEO content for /newsjacking/[audience].
 *
 * NewsJack's authority and product fit is the music-PR ecosystem, so these
 * pages target the audiences it actually serves, each with distinct content
 * (real triggers, real angles, real playbooks) rather than thin templated
 * filler, which is what gets pSEO penalised.
 *
 * Stats describe the product as built, not outcomes nobody measured: cadences
 * from vercel.json, prices from PRICING_TIERS, feed counts derived from SOURCES.
 */

import { SOURCE_COUNTS } from '@/lib/alternatives-pseo'
import { SOURCES } from '@/lib/engine/sources'

export interface NewsjackAngle {
  /** The kind of story that breaks. */
  trigger: string
  /** The move to make on it. */
  move: string
}

export interface NewsjackAudienceStat {
  label: string
  value: string
  description: string
}

export interface NewsjackAudience {
  slug: string
  /** Plural audience, e.g. "Independent artists". */
  audience: string
  /** SEO <title>. */
  title: string
  metaDescription: string
  /** H1. */
  heading: string
  /** One-line sub-hero. */
  subhead: string
  /** 2–3 sentence intro. */
  intro: string
  /** Why newsjacking matters for this audience specifically. */
  why: string
  /** Concrete trigger → move examples. */
  angles: NewsjackAngle[]
  /** A short, actionable playbook. */
  playbook: string[]
  /** Sources / signals this audience should watch. */
  signals: string[]
  /** Slugs of related audiences for internal linking. */
  related: string[]
  stats: NewsjackAudienceStat[]
}

export const NEWSJACK_AUDIENCES: NewsjackAudience[] = [
  {
    slug: 'independent-artists',
    audience: 'Independent artists',
    title: 'Newsjacking for independent artists: music news into fans',
    metaDescription:
      'How independent artists turn breaking music news into timely posts that get noticed, without a PR budget. Real angles, a simple playbook, and the sources to watch.',
    heading: 'Newsjacking for independent artists',
    subhead: 'Ride the story while it is still moving, without a PR budget.',
    intro:
      'You do not need a press team to get attention. You need to say something sharp about a story everyone is already talking about, before the window closes. That is newsjacking, and for an independent artist it is some of the cheapest reach there is.',
    why: 'Labels and big acts have people watching the news cycle full-time. You do not. So the stories break, peak and fade while you are in the studio or at your day job. The artists who cut through are not the loudest, they are the fastest with a genuine take. Catching a Spotify policy change or a viral release the morning it lands, with a one-line opinion only a working musician would have, gets more eyes than a month of "new single out now" posts.',
    stats: [
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no end date.',
      },
      {
        label: 'Platform newsrooms',
        value: '5',
        description: 'Spotify, Apple, YouTube and Bandcamp feeds, read at the source.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
    ],
    angles: [
      {
        trigger: 'Spotify or Apple Music changes royalty or discovery rules',
        move: 'Post the plain-English version for artists at your level, with the one consequence nobody else is naming.',
      },
      {
        trigger: 'A DIY artist goes viral off one TikTok',
        move: 'Break down what actually worked from a maker’s seat, not a marketer’s. That is the detail other artists will save.',
      },
      {
        trigger: 'A major drops a surprise release or feud kicks off',
        move: 'Tie it to a release tactic indie artists can copy this week, so your post is useful, not just a reaction.',
      },
    ],
    playbook: [
      'Pick one platform you actually post on. Master timing there before adding others.',
      'Have a point of view a fan could disagree with. A safe take is invisible.',
      'Move inside the first 6–12 hours. After that you are commenting on old news.',
      'Always anchor back to your music or your craft, so attention has somewhere to go.',
    ],
    signals: [
      'Streaming platform announcements (Spotify, Apple Music, YouTube Music)',
      'TikTok and Reels music trends',
      'DIY and distribution news (DistroKid, TuneCore, Bandcamp)',
      'Viral indie release stories',
    ],
    related: [
      'music-marketers',
      'artist-managers',
      'playlist-pitching',
      'venues-festivals',
      'sync-licensing',
    ],
  },
  {
    slug: 'record-labels',
    audience: 'Record labels',
    title: 'Newsjacking for record labels: position your roster on news',
    metaDescription:
      'How record labels use breaking industry news to position their roster and stay front of mind with press and playlists. Angles, playbook and sources to monitor.',
    heading: 'Newsjacking for record labels',
    subhead: 'Position your roster against the story, while it is still the story.',
    intro:
      'A label lives or dies on timing and relationships. Newsjacking is both at once: it puts your roster in the conversation the day it matters, and it gives press and playlist contacts a reason to hear from you that is not another pitch.',
    why: 'Your acts are not the only ones chasing the same coverage. What moves a journalist is relevance plus speed: a smart line tied to a story they are already writing about. When a distribution deal, an algorithm change or a genre moment breaks, a label that can connect it to an artist on its roster within hours owns a slot a slower label never sees.',
    stats: [
      {
        label: 'Music-lane feeds',
        value: String(SOURCE_COUNTS.musicFeeds),
        description: 'Trade press, platform newsrooms, regulators and topic queries.',
      },
      {
        label: 'Regulator feeds',
        value: '5',
        description: 'US Copyright Office, CMA, UK IPO, DCMS and Gazette insolvency notices.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
    ],
    angles: [
      {
        trigger: 'A major distribution or licensing deal is announced',
        move: 'Frame what it means for independent labels and which of your acts it helps or threatens.',
      },
      {
        trigger: 'A genre your roster sits in has a breakout moment',
        move: 'Put your artists forward as the credible voices, with a take that earns the journalist their angle.',
      },
      {
        trigger: 'A chart or streaming-metric story breaks',
        move: 'Offer the operator’s read on what the number hides, and have a roster example ready.',
      },
    ],
    playbook: [
      'Map each act to the story types that naturally include them.',
      'Keep a live list of journalists and curators by beat, so speed is a contact problem solved in advance.',
      'Lead with the angle, not the ask. The pitch follows the relevance.',
      'Track which stories converted to coverage and double down on those triggers.',
    ],
    signals: [
      'Distribution and licensing deals',
      'Chart and streaming-metric reports',
      'Genre trend pieces and scene coverage',
      'Platform policy and royalty changes',
    ],
    related: [
      'music-pr-agencies',
      'artist-managers',
      'radio-promotion',
      'music-tech-founders',
      'sync-licensing',
    ],
  },
  {
    slug: 'music-pr-agencies',
    audience: 'Music PR agencies',
    title: 'Newsjacking for music PR agencies: land coverage same day',
    metaDescription:
      'How music PR agencies use real-time news monitoring to land timely coverage for clients and prove campaign value. Angles, workflow and the sources to watch.',
    heading: 'Newsjacking for music PR agencies',
    subhead: 'Land timely coverage your clients can see, on the day it matters.',
    intro:
      'Reactive PR is where agencies earn their fee. Anyone can send a release; the value is catching the moment a client genuinely fits a breaking story and getting the right journalist the angle before the deadline. Newsjacking is that motion, made repeatable across a whole client roster.',
    why: 'Coverage that lands the same day a story breaks is the kind clients screenshot and forward. It also protects retainers: it is visible, fast and obviously skilled. The hard part is monitoring enough sources, across enough beats, for enough clients, to spot the fit in time. That is a tooling problem, not a talent one.',
    stats: [
      {
        label: 'Curated feeds',
        value: String(SOURCE_COUNTS.feeds),
        description: `Trade press, platform newsrooms and regulators across ${SOURCE_COUNTS.industries} industries.`,
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'Scored stories and angles in your inbox each morning on paid plans.',
      },
      {
        label: 'Custom keywords',
        value: '25',
        description: 'Client names and beats to track, on Creator plans and above.',
      },
    ],
    angles: [
      {
        trigger: 'A story breaks that one client is a perfect comment for',
        move: 'Get the journalist a sharp, quotable line within the hour, tied to their existing angle.',
      },
      {
        trigger: 'A trend piece is clearly being written across outlets',
        move: 'Offer a client as the named expert before the writer finishes their list of sources.',
      },
      {
        trigger: 'A rival’s campaign or artist is in the news',
        move: 'Find the adjacent angle that puts your client in the same conversation, credibly.',
      },
    ],
    playbook: [
      'Tag every client by the beats and triggers that include them.',
      'Pre-write client one-liners and bios so a reactive pitch is minutes, not hours.',
      'Brief journalists by beat, not by blast. Relevance is the whole game.',
      'Report the timeline to clients: story broke at X, we pitched at Y, coverage landed at Z.',
    ],
    signals: [
      'Breaking music and culture news across outlets',
      'Journalist beats and who is writing what',
      'Trend pieces forming across multiple titles',
      'Client-adjacent stories and rival activity',
    ],
    related: ['record-labels', 'radio-promotion', 'artist-managers', 'music-tech-founders'],
  },
  {
    slug: 'artist-managers',
    audience: 'Artist managers',
    title: 'Newsjacking for artist managers: which story to jump on',
    metaDescription:
      'How artist managers spot the cultural moments worth jumping on and protect their artist from the ones that are not. Real angles, a playbook and sources to watch.',
    heading: 'Newsjacking for artist managers',
    subhead: 'Spot the moment worth jumping on, and the one to leave alone.',
    intro:
      'A manager’s job is judgement under time pressure. Newsjacking is exactly that: deciding, fast, whether a breaking story is a moment your artist should ride or a fire to stay clear of. Done well it builds an artist’s voice. Done badly it is the screenshot that follows them.',
    why: 'Artists are pulled toward every trend and away from the few that actually fit. Your edge is filtering: which stories match your artist’s identity, where they can say something real, and when the window is genuinely open. Catching the right moment early is reach. Catching the wrong one is a clean-up job.',
    stats: [
      {
        label: 'Relevance floor',
        value: '0.4',
        description:
          'Every story is scored from 0 to 1 for your industry. Below 0.4 is not stored.',
      },
      {
        label: 'Anti-slop check',
        value: 'Every draft',
        description: 'Each draft is scored for generic AI phrasing before you see it.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'Scored stories and angles in your inbox each morning on paid plans.',
      },
    ],
    angles: [
      {
        trigger: 'A cultural moment lines up with your artist’s identity',
        move: 'Move early with a take that sounds like them, not a brand chasing a trend.',
      },
      {
        trigger: 'An industry story affects how your artist earns',
        move: 'Have them speak as an insider on it. That credibility outlasts the news cycle.',
      },
      {
        trigger: 'A controversy is dragging in adjacent artists',
        move: 'Decide fast whether silence or a sharp, principled line serves them better.',
      },
    ],
    playbook: [
      'Write down your artist’s point of view in advance, so reactions are consistent.',
      'Separate "trend that fits" from "trend that is just loud". Most are the latter.',
      'Protect the brand: not every moment is yours to take.',
      'When you do move, move while the story is alive, not after.',
    ],
    signals: [
      'Cultural and music news with identity fit',
      'Industry stories affecting artist income',
      'Controversies pulling in adjacent acts',
      'Platform and release-timing news',
    ],
    related: [
      'independent-artists',
      'record-labels',
      'music-marketers',
      'venues-festivals',
      'sync-licensing',
    ],
  },
  {
    slug: 'playlist-pitching',
    audience: 'Playlist pitchers',
    title: 'Newsjacking for playlist pitchers: curators listen today',
    metaDescription:
      'How playlist pitchers use breaking news and editorial moments to time pitches and give curators a reason to listen. Angles, a playbook and sources to watch.',
    heading: 'Newsjacking for playlist pitching',
    subhead: 'Give a curator a reason to listen today, not next cycle.',
    intro:
      'Curators get pitched constantly and can only read a fraction of it. The pitches that land give them a reason that is true today: a moment, a trend, a story their listeners already care about. Newsjacking is how you find that reason instead of waiting your turn in the inbox.',
    why: 'Editorial and influential user playlists move with the culture. A track that fits a moment (a genre having a wave, a viral sound, a seasonal or news-driven theme) is an easy yes because it makes the curator look current. Catching that alignment early, and pitching while the moment is live, usually beats a generic pitch sent in the wrong week.',
    stats: [
      {
        label: 'Platform newsrooms',
        value: '5',
        description: 'Spotify, Apple, YouTube and Bandcamp feeds, read at the source.',
      },
      {
        label: 'Topic queries',
        value: '5',
        description:
          'Google News searches on royalties, labels, copyright and more, limited to two days.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
    ],
    angles: [
      {
        trigger: 'A genre or sound is visibly having a moment',
        move: 'Pitch the track that fits it now, with the trend as your opening line, not your afterthought.',
      },
      {
        trigger: 'A platform pushes a new editorial theme or feature',
        move: 'Map your roster to it and pitch before the obvious names flood in.',
      },
      {
        trigger: 'A news event creates a clear thematic hook',
        move: 'Offer the curator a track that fits the theme their listeners are already feeling.',
      },
    ],
    playbook: [
      'Lead the pitch with the timely reason, then the track. Relevance first.',
      'Match the track to the moment honestly. A forced fit burns the relationship.',
      'Pitch inside the window. Trends in playlisting move in days, not weeks.',
      'Keep curator beats and tastes on file so speed is just good admin.',
    ],
    signals: [
      'Editorial playlist theme and feature launches',
      'Genre waves and viral sounds',
      'Seasonal and news-driven listening themes',
      'Platform discovery and algorithm changes',
    ],
    related: ['independent-artists', 'music-marketers', 'radio-promotion', 'sync-licensing'],
  },
  {
    slug: 'radio-promotion',
    audience: 'Radio pluggers',
    title: 'Newsjacking for radio pluggers: get producers to play it',
    metaDescription:
      'How radio pluggers use breaking news and timing to give producers a reason to play a record this week. Real angles, a playbook and the sources to monitor.',
    heading: 'Newsjacking for radio promotion',
    subhead: 'Give a producer a reason to play it this week.',
    intro:
      'Radio runs on relevance and relationships, and producers decide fast. A record tied to a live story (an anniversary, a moment, a news hook the show is already covering) is an easier add than a record pitched cold. Newsjacking is how you find that hook before the playlist meeting.',
    why: 'Stations want to sound current. A plugger who can connect a track to what the show is already talking about gives the producer an easy yes and the presenter a natural link. The skill is spotting the hook in time and getting it to the right producer with the relationship to act. Miss the week and the same record is just another submission.',
    stats: [
      {
        label: 'Radio and podcast feeds',
        value: String(SOURCES['radio-podcast'].length),
        description: 'Including Podnews, Radio World, RadioInsight, RAIN News and Radio Ink.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'Scored stories and angles in your inbox each morning on paid plans.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
    ],
    angles: [
      {
        trigger: 'A news story or anniversary lines up with a track’s theme',
        move: 'Hand the producer the hook and the link, not just the record.',
      },
      {
        trigger: 'An artist is suddenly in the wider news',
        move: 'Move their record to producers while the name carries its own reason to play it.',
      },
      {
        trigger: 'A scene or sound the station backs has a moment',
        move: 'Pitch the track as part of that moment, so it fits the show’s sound right now.',
      },
    ],
    playbook: [
      'Know each show’s sound and what it is currently leaning into.',
      'Lead with the hook the presenter can say on air, then the track.',
      'Get it to the producer who can actually action it, fast.',
      'Respect the window. Radio decisions are often weekly, so timing matters.',
    ],
    signals: [
      'News hooks and anniversaries that fit a track',
      'Artists entering the wider news cycle',
      'Scene and genre moments stations back',
      'Station playlist and format changes',
    ],
    related: ['music-pr-agencies', 'record-labels', 'playlist-pitching'],
  },
  {
    slug: 'music-marketers',
    audience: 'Music marketers',
    title: 'Newsjacking for music marketers: content that travels',
    metaDescription:
      'How music marketers turn breaking industry news into timely content and campaign angles that actually travel. Real examples, a playbook and the sources to watch.',
    heading: 'Newsjacking for music marketers',
    subhead: 'Turn the day’s story into content that travels.',
    intro:
      'A scheduled content calendar is necessary and forgettable. The posts that travel are the ones tied to what people are already talking about. Newsjacking is the reactive layer on top of your plan: the timely angle that earns reach the calendar never will.',
    why: 'Reach today is mostly relevance and timing. A take on a breaking story, posted while it is live, often outperforms polished evergreen content because the audience is already leaning in. The constraint is spotting the right story fast enough and having a point of view ready. That is a monitoring and judgement problem, and it is the one worth solving.',
    stats: [
      {
        label: 'Post formats',
        value: '3',
        description: 'LinkedIn posts, Twitter threads and newsletter sections.',
      },
      {
        label: 'Curated feeds',
        value: String(SOURCE_COUNTS.feeds),
        description: `Trade press, platform newsrooms and regulators across ${SOURCE_COUNTS.industries} industries.`,
      },
      {
        label: 'Creator plan',
        value: '£9/mo',
        description: '20 jacks a day across three industries, in your own voice.',
      },
    ],
    angles: [
      {
        trigger: 'An industry story is dominating the feed',
        move: 'Publish the take your audience would actually save, while attention is peaking.',
      },
      {
        trigger: 'A platform or tool everyone uses changes',
        move: 'Ship the practical "what this means for you" before the explainers pile up.',
      },
      {
        trigger: 'A campaign or release is going viral',
        move: 'Break down why it worked from a marketer’s seat. That is the post peers share.',
      },
    ],
    playbook: [
      'Run a reactive lane alongside the calendar, briefed and ready to move.',
      'Have a house point of view so reactions are fast and consistent.',
      'Publish inside the window; a day late is a different, smaller story.',
      'Measure which triggers drive saves and shares, and lean into them.',
    ],
    signals: [
      'Trending industry and culture stories',
      'Platform and tool changes',
      'Viral campaigns and releases',
      'Data and report drops worth a take',
    ],
    related: [
      'independent-artists',
      'artist-managers',
      'playlist-pitching',
      'venues-festivals',
      'music-tech-founders',
    ],
  },
  {
    slug: 'venues-festivals',
    audience: 'Music venues and festivals',
    title: 'Newsjacking for venues and festivals: into ticket sales',
    metaDescription:
      'How music venues and festivals turn breaking touring, culture, and ticketing news into ticket sales. Real-world angles, a playbook, and sources.',
    heading: 'Newsjacking for music venues and festivals',
    subhead: 'Turn industry news and tour announcements into venue foot traffic and ticket sales.',
    intro:
      'Venues and festivals live and die by community relevance. When touring news, artist announcements, or local cultural moments break, being the first to frame it for your local audience keeps your stage in the spotlight and drives ticket sales.',
    why: 'Many venues only post their own calendar. But fans care about the broader music culture. When a major act announces a stadium tour, a local festival can newsjack by highlighting past shows of that act or highlighting adjacent local indie artists. When ticketing policy shifts dominate the news, sharing your fair-ticketing approach positions you as a fan-first community pillar.',
    stats: [
      {
        label: 'Live and touring feeds',
        value: String(SOURCES['live-touring'].length),
        description: 'Including IQ, Access All Areas, Pollstar, Billboard and Variety Music.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no end date.',
      },
    ],
    angles: [
      {
        trigger: 'A major artist announces a stadium tour or viral performance',
        move: 'Highlight a local connection, either when they played your stage early on, or local acts on your upcoming bill that share their sound.',
      },
      {
        trigger: 'Ticketing platforms face backlash over fees or dynamic pricing',
        move: 'Share your venue’s transparent fee policy and direct-to-fan ticketing values, turning consumer anger into direct support.',
      },
      {
        trigger: 'A genre or cultural trend starts trending on social media',
        move: 'Announce a themed night or spotlight upcoming bookings that fit the trend, capturing search intent while the wave is peaking.',
      },
    ],
    playbook: [
      'Dig up archive footage and photos of major artists who played your stage early in their careers.',
      'Position your booking team as curatorial guides, sharing why certain upcoming acts are worth catching.',
      'React immediately to local city events and nightlife policy changes to show civic leadership.',
      'Always link directly to ticket buying options or mailing list signups on every reactive post.',
    ],
    signals: [
      'Major tour announcements and festival lineups',
      'Ticketing industry policy and pricing debates',
      'Local city nightlife regulation updates',
      'Viral performance and festival moments',
    ],
    related: ['independent-artists', 'music-marketers', 'record-labels'],
  },
  {
    slug: 'music-tech-founders',
    audience: 'Music-tech founders',
    title: 'Newsjacking for music-tech founders: explain the shift',
    metaDescription:
      'How music-tech founders turn platform updates, licensing rulings and industry shifts into posts that build authority and bring in signups. Angles, a playbook and sources.',
    heading: 'Newsjacking for music-tech founders',
    subhead:
      'Establish market authority by translating complex music-industry changes into actionable business insights.',
    intro:
      'In the crowded music-tech landscape, features do not build trust. Expertise does. When streaming algorithms, copyright law, or funding trends shift, founders who clarify the noise for artists and labels build credibility that converts users.',
    why: 'Artists and industry pros are busy. When complex platform changes or industry acquisitions happen, they look for experts to tell them what it actually means for their business. As a music-tech founder, newsjacking is a cost-effective way to build a thought-leadership funnel that directs highly targeted traffic straight to your platform.',
    stats: [
      {
        label: 'Music-lane feeds',
        value: String(SOURCE_COUNTS.musicFeeds),
        description: 'Including Music Business Worldwide, Music Ally and Complete Music Update.',
      },
      {
        label: 'Regulator feeds',
        value: '5',
        description: 'US Copyright Office, CMA, UK IPO, DCMS and Gazette insolvency notices.',
      },
      {
        label: 'Pro plan',
        value: '£29/mo',
        description: 'Ten industries, your own voice profile and full API access.',
      },
    ],
    angles: [
      {
        trigger: 'Streaming platforms update their payout algorithms or royalty structures',
        move: 'Explain the technical breakdown and exact impact on artist payouts, positioning your tech as the creator-friendly alternative or solution.',
      },
      {
        trigger: 'New AI audio generation or licensing laws are debated in Congress',
        move: 'Offer a clear developer or founder perspective on copyright compliance, showing your tech is built for long-term sustainability.',
      },
      {
        trigger: 'A major music-industry tech platform goes down or changes terms',
        move: 'Provide a comparison or migration guide showing how users can secure their data or distribution using modern tech standard practices.',
      },
    ],
    playbook: [
      'Focus on depth and clarity. A generic reaction is ignored; a technical breakdown is bookmarked.',
      'Avoid defensive pitches. Lead with educational value, referencing your product only where it solves the problem.',
      'Translate trade jargon into plain English for working music professionals.',
      'Compile your insights into LinkedIn articles or threads, linking directly to your platform’s resources.',
    ],
    signals: [
      'Music trade press (Music Business Worldwide, Music Ally)',
      'AI copyright and licensing legal developments',
      'Streaming API updates and platform policy shifts',
      'Tech funding and consolidation announcements',
    ],
    related: ['record-labels', 'music-marketers', 'music-pr-agencies'],
  },
  {
    slug: 'sync-licensing',
    audience: 'Sync and licensing professionals',
    title: 'Newsjacking for sync and licensing: reach music supervisors',
    metaDescription:
      'How sync agents and licensing pros turn film, TV, and viral media moments into sync placements and catalogue pitches. Angles, playbooks and signals.',
    heading: 'Newsjacking for sync and licensing',
    subhead:
      'Ride viral media moments, TV syncs, and film releases to get your catalogue in front of music supervisors.',
    intro:
      "Music supervisors move with the cultural zeitgeist. When a sync placement goes viral, or a specific aesthetic dominates film/TV discussion, sync and licensing professionals who pitch matching catalogue tracks quickly stand a better chance of catching the supervisor's attention.",
    why: 'Supervisors are flooded with generic catalogues. But their needs are hyper-specific and urgent. When a show like Stranger Things or Saltburn makes an old song a massive hit, supervisors across the industry start looking for similar music. Newsjacking these aesthetic waves lets you pitch the right track while supervisors are looking for it.',
    stats: [
      {
        label: 'Sync and licensing feeds',
        value: String(SOURCES['sync-licensing'].length),
        description:
          'Including Music Connection, MBW sync, Hollywood Reporter Music and the UK IPO.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'Scored stories and angles in your inbox each morning on paid plans.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'Every feed is checked every five minutes.',
      },
    ],
    angles: [
      {
        trigger: 'A classic track gets a major sync placement and goes viral on charts',
        move: 'Pitch your catalogue’s equivalent vibe or era to supervisors working on similar upcoming projects.',
      },
      {
        trigger: 'A new movie or TV show with a highly distinct soundtrack style breaks out',
        move: 'Curate and share a public playlist of your catalogue’s best tracks matching that sonic universe.',
      },
      {
        trigger: 'A major video game or sports league announces a new season or partnership',
        move: 'Target supervisors with high-energy, lyric-aligned tracks before the soundtrack locks.',
      },
    ],
    playbook: [
      'Maintain metadata-rich playlists grouped by mood, era, and current TV trends.',
      'Pitch supervisors directly with context: "Here\'s a 90s shoegaze list matching the vibe of [Trending Show]".',
      'Comment on why certain sync placements work so well to show your understanding of visual media.',
      'Keep pitches short and link to high-quality audio files with metadata intact.',
    ],
    signals: [
      'Trending TV shows, movie trailers, and visual media soundscapes',
      'Viral chart-topping sync placements',
      'Music supervisor interviews and upcoming production briefs',
      'Gaming and sports sync partnerships',
    ],
    related: ['independent-artists', 'record-labels', 'artist-managers'],
  },
]

export function getAudience(slug: string): NewsjackAudience | undefined {
  return NEWSJACK_AUDIENCES.find((a) => a.slug === slug)
}
