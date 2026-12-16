/**
 * Hand-curated seed data for the Newsjack daily-briefings pSEO directory.
 *
 * In production: a daily cron snapshots the top scored stories from Supabase
 * into a file like `data/briefings/YYYY-MM-DD.json` then static-revalidate
 * publishes the page. The cron skips days without 5+ stories scoring 60+ to
 * keep a quality floor.
 *
 * For now, three hand-built briefings prove the template + the JSON-LD
 * NewsArticle schema. Bulk fill follows once the cron is wired.
 */

export type Urgency = 'critical' | 'high' | 'medium' | 'low'

export type StoryAngle = {
  platform: 'twitter' | 'linkedin'
  text: string
}

export type BriefingStory = {
  id: string
  title: string
  summary: string
  source: string
  sourceUrl: string
  relevanceScore: number
  viralPotential: number
  urgency: Urgency
  topicSlug: string
  topicLabel: string
  angles: StoryAngle[]
  postingWindow: string
  /** A finished, copy-ready draft for the lead story only (house voice). */
  readyToPost?: string
}

export type Briefing = {
  date: string
  headline: string
  intro: string
  stories: BriefingStory[]
}

export const briefings: Briefing[] = [
  {
    date: '2026-05-07',
    headline: 'Music industry news, 7 May 2026 — 5 stories worth posting about today',
    intro:
      "Five stories crossed the monitor this morning that score above 70 for posting potential. Lead is the BBC Sounds personalisation pivot. Below each story is a Twitter angle, a LinkedIn longer-form take, and the realistic newsjack window before the conversation moves on.",
    stories: [
      {
        id: '7m1',
        title: 'BBC Sounds rolls out personalised playlists for licence-fee subscribers',
        summary:
          'BBC announced personalised playlist generation inside BBC Sounds, available to all UK licence-fee holders. Built on the iPlayer recommendations stack. No paid-tier yet.',
        source: 'Music Business Worldwide',
        sourceUrl: 'https://www.musicbusinessworldwide.com',
        relevanceScore: 88,
        viralPotential: 81,
        urgency: 'high',
        topicSlug: 'bbc-sounds',
        topicLabel: 'BBC Sounds',
        angles: [
          {
            platform: 'twitter',
            text: 'BBC Sounds shipped personalised playlists for every UK licence-fee holder this morning. UK indie artists: this is the first time BBC editorial logic is exposed in a recommender. The next 48 hours of submissions will set the training signal.',
          },
          {
            platform: 'linkedin',
            text: "BBC Sounds rolled out personalised playlists today for every UK licence-fee holder. Three things this changes for indie music PR: (1) editorial pitching now feeds a recommender, not just a programme. (2) Submission timing matters more — first 48 hours after release are the training-signal window. (3) The boundary between BBC Introducing and the rest of the BBC Sounds catalogue is now algorithmic. If you're pitching a UK release this month, factor in the personalisation surface.",
          },
        ],
        postingWindow: 'Next 6 hours peak. Decay sharp after 48h.',
      },
      {
        id: '7m2',
        title: 'Spotify cuts royalty floor for tracks under 500 streams in 2026',
        summary:
          'Spotify confirmed at its London policy event that the 500-stream threshold for monetisation is unchanged from the 2024 announcement. UK indie distributors raised concerns publicly.',
        source: 'Hypebot',
        sourceUrl: 'https://www.hypebot.com',
        relevanceScore: 82,
        viralPotential: 76,
        urgency: 'high',
        topicSlug: 'spotify-royalties',
        topicLabel: 'Spotify Royalties',
        angles: [
          {
            platform: 'twitter',
            text: 'Spotify confirmed the 500-stream royalty floor stays in 2026. UK indie distributors pushing back. The angle for indie artists: not whether the floor moves, but whether your release has a viable Spotify ecosystem post-floor — radio, sync, playlists outside Spotify.',
          },
          {
            platform: 'linkedin',
            text: "Spotify confirmed today that the 500-stream royalty threshold stays in 2026. The framing battle is on whether this protects creators from fraud or punishes the long tail. Both are partly true. For indie acts releasing this year, the pragmatic question is what your non-Spotify revenue model looks like — Bandcamp, sync, radio, merch. The 500-stream debate is news. The structural shift is acts treating Spotify as one channel among five, not as their primary revenue.",
          },
        ],
        postingWindow: 'Next 24 hours. Long-tail topic — evergreen take.',
      },
      {
        id: '7m3',
        title: 'GoldState completes £40M round, eyes UK indie label acquisitions',
        summary:
          "GoldState's Bridgepoint-led round closed today. Public statements signal acquisition appetite for UK indie labels in the £2-10M revenue range.",
        source: 'Music Business Worldwide',
        sourceUrl: 'https://www.musicbusinessworldwide.com',
        relevanceScore: 78,
        viralPotential: 71,
        urgency: 'medium',
        topicSlug: 'independent-labels',
        topicLabel: 'Independent Labels',
        angles: [
          {
            platform: 'twitter',
            text: "GoldState closed £40M today, signalling UK indie label M&A. Independent label founders: now is the worst time to take a meeting if you don't already know what you'd say yes to. The window will be open six months — use the first three to define your no.",
          },
          {
            platform: 'linkedin',
            text: "GoldState closed a £40M round led by Bridgepoint and named UK indie label acquisitions as a priority. The next two quarters will see inbound activity for any indie label in the £2-10M revenue band. The trap: most founders haven't written down what they'd accept — equity split, earn-out structure, artist roster control, A&R independence. The first inbound is a fishing trip. The second is a frame. By the third you've negotiated against yourself. Pre-write your no.",
          },
        ],
        postingWindow: 'Posting window 5-7 days. Evergreen take possible.',
      },
      {
        id: '7m4',
        title: 'Resident Advisor cuts editorial team by 30 percent',
        summary:
          'Long-form publication Resident Advisor announced an editorial restructure today. Print magazine paused. Online editorial team reduced.',
        source: 'Pitchfork News',
        sourceUrl: 'https://pitchfork.com/news',
        relevanceScore: 73,
        viralPotential: 80,
        urgency: 'high',
        topicSlug: 'media',
        topicLabel: 'Music Media',
        angles: [
          {
            platform: 'twitter',
            text: "Resident Advisor cut 30% of its editorial team today. The electronic music coverage map keeps thinning. If you're an electronic act planning Q3-Q4, your press strategy needs three new outlets. Mixmag, Crack, and DJ Mag's online team — who's left, and who replaces RA's long-form?",
          },
          {
            platform: 'linkedin',
            text: "Resident Advisor announced an editorial restructure today, cutting roughly 30 percent of editorial staff and pausing the print magazine. The story under the story is the long-form coverage gap in electronic music. Mixmag, Crack, DJ Mag, and Bandcamp Daily collectively cover what RA used to do alone. For artist managers and electronic-music PR: the pitching map for the second half of 2026 needs redrawing. The publications worth investing relationships in have shifted.",
          },
        ],
        postingWindow: 'Next 12 hours peak. Sympathy + pivot angle.',
      },
      {
        id: '7m5',
        title: 'TikTok-to-Spotify Discovery flow shows 40 percent drop in 2026',
        summary:
          'New report from Chartmetric shows TikTok-driven Spotify discovery rates fell 40 percent in 2026 vs 2024. UK indie artists most affected.',
        source: 'Chartmetric Insights',
        sourceUrl: 'https://chartmetric.com/insights',
        relevanceScore: 71,
        viralPotential: 78,
        urgency: 'medium',
        topicSlug: 'discovery',
        topicLabel: 'Music Discovery',
        angles: [
          {
            platform: 'twitter',
            text: "Chartmetric: TikTok→Spotify discovery dropped 40% in 2026. The audience is still on TikTok. The conversion path broke. Test paths: link-in-bio funnels with auto-play, IG Reels with Spotify-Story handoffs, YouTube Shorts.",
          },
          {
            platform: 'linkedin',
            text: "Chartmetric reported today that TikTok-to-Spotify discovery rates fell 40 percent in 2026 versus 2024. The audience didn't disappear — it stopped converting. Three readings: (1) the friction between the platforms increased materially, (2) attribution windows moved, or (3) TikTok ecosystem maturity flattened the funnel. For artist marketers, the practical move is to test alternate handoff paths — link-in-bio funnels with auto-play, IG Reels with Spotify-Story handoffs, YouTube Shorts. Don't optimise the broken funnel; rebuild the new one.",
          },
        ],
        postingWindow: 'Next 5 days. Evergreen take possible.',
      },
    ],
  },
  {
    date: '2026-05-08',
    headline: 'Music industry news, 8 May 2026 — 4 stories worth posting about today',
    intro:
      'Quieter morning than yesterday. Four stories scored above the 60 floor. Lead is the major-label TikTok deal renegotiation that broke overnight US time.',
    stories: [
      {
        id: '8m1',
        title: 'Universal and Warner reopen TikTok deal mid-cycle',
        summary:
          'Universal Music Group and Warner Music Group jointly reopened their TikTok licensing terms mid-cycle, citing audience-data parity and royalty rate concerns.',
        source: 'Variety Music',
        sourceUrl: 'https://variety.com/c/music',
        relevanceScore: 84,
        viralPotential: 79,
        urgency: 'high',
        topicSlug: 'tiktok-licensing',
        topicLabel: 'TikTok Licensing',
        angles: [
          {
            platform: 'twitter',
            text: 'Universal + Warner reopened their TikTok deals mid-cycle. The angle for indies: when the majors fight for terms, indies move first. If your distributor opt-out is annual, this week is the moment to ask what your terms actually look like.',
          },
          {
            platform: 'linkedin',
            text: 'Universal and Warner reopened their TikTok licensing deals mid-cycle today, in a coordinated move citing audience-data parity. The story for indie labels and DIY artists: distributor terms with TikTok are typically annual opt-in/opt-out, often invisible to the artist signing the contract. The next two weeks are the moment to read your distributor agreement closely and ask what your TikTok rate, audience-data access, and opt-out provisions actually say. The majors are negotiating in public; indies should negotiate in private.',
          },
        ],
        postingWindow: 'Next 24 hours peak. Hot take + pragmatic advice combo works.',
      },
      {
        id: '8m2',
        title: 'BBC Introducing hits 25-year anniversary milestone',
        summary:
          'BBC Introducing celebrated 25 years today. Programme has launched 1,200+ artists into BBC Radio 1 daytime since 1999.',
        source: 'BBC News',
        sourceUrl: 'https://www.bbc.co.uk/news',
        relevanceScore: 75,
        viralPotential: 70,
        urgency: 'medium',
        topicSlug: 'bbc-introducing',
        topicLabel: 'BBC Introducing',
        angles: [
          {
            platform: 'twitter',
            text: "BBC Introducing turns 25 today. The submission stack changed completely in those years. The data point that holds: 1,200+ artists launched into Radio 1 daytime. Submitting is still the cheapest pitch in UK music — your submission this week is the strongest play.",
          },
          {
            platform: 'linkedin',
            text: "BBC Introducing turned 25 today. Worth marking. The programme has launched over 1,200 artists into BBC Radio 1 daytime since 1999. The structural fact UK indie artists keep underrating: BBC Introducing remains the cheapest, most credentialled pitch in UK music. The submission system is free, the editorial bar is real, and a single play opens doors that paid PR can't. If you're sitting on an unsubmitted release this anniversary week, the timing is on your side.",
          },
        ],
        postingWindow: 'Next 48 hours. Anniversary timing helps the share rate.',
      },
      {
        id: '8m3',
        title: 'Bandcamp announces UK editorial team hire',
        summary:
          "Bandcamp Daily hired a UK Editorial Director, signalling deeper UK indie editorial coverage. First UK-specific editorial role since the Epic Games acquisition.",
        source: 'Bandcamp Daily',
        sourceUrl: 'https://daily.bandcamp.com',
        relevanceScore: 70,
        viralPotential: 64,
        urgency: 'medium',
        topicSlug: 'media',
        topicLabel: 'Music Media',
        angles: [
          {
            platform: 'twitter',
            text: "Bandcamp hired a UK Editorial Director. First UK-specific editorial role at Bandcamp since Epic acquired them. UK indie press strategy this Q3 should add Bandcamp Daily to the regular pitch list — the editorial bar is shifting.",
          },
          {
            platform: 'linkedin',
            text: "Bandcamp Daily hired a UK Editorial Director, the first UK-specific editorial appointment at Bandcamp since the Epic Games acquisition. For UK indie artist PR, this is a quiet structural change: Bandcamp's editorial weight in the UK has been inconsistent for two years. A dedicated UK editorial role rebuilds it. Add Bandcamp Daily to your regular pitch list for Q3, alongside Crack, Loud and Quiet, So Young.",
          },
        ],
        postingWindow: 'Next 5 days. Niche but quietly important to UK PR ecosystem.',
      },
      {
        id: '8m4',
        title: 'Independent Music Companies Association reports record 2025 UK growth',
        summary:
          'IMPALA reported UK independent music sector grew 14 percent in 2025, outpacing the major-label aggregate by 6 percentage points.',
        source: 'Music Week',
        sourceUrl: 'https://www.musicweek.com',
        relevanceScore: 68,
        viralPotential: 62,
        urgency: 'medium',
        topicSlug: 'independent-labels',
        topicLabel: 'Independent Labels',
        angles: [
          {
            platform: 'twitter',
            text: "IMPALA: UK indie music sector grew 14% in 2025, outpacing majors by 6 points. The story isn't market share — it's that indies built durable revenue streams (Bandcamp, sync, vinyl, direct fan platforms) while majors stayed streaming-dependent.",
          },
          {
            platform: 'linkedin',
            text: 'IMPALA reported the UK independent music sector grew 14 percent in 2025, outpacing the major-label aggregate by 6 percentage points. The interesting reading is not market share, which is still asymmetric. The interesting reading is revenue durability. Indies built revenue mix — Bandcamp, sync, vinyl, direct fan platforms, merch — while major-label revenue stayed streaming-dependent. When streaming flattens, the durability gap shows up. The 14 percent number is the visible part. The portfolio resilience is the structural advantage.',
          },
        ],
        postingWindow: 'Posting window 5-7 days. Worth a longer-form take.',
      },
    ],
  },
  {
    date: '2026-05-09',
    headline: 'Music industry news, 9 May 2026 — 5 stories worth posting about today',
    intro:
      'Friday morning produced five high-scoring stories. Lead is the Spotify Wrapped 2026 announcement that broke overnight, with implications for the December campaign cycle.',
    stories: [
      {
        id: '9m1',
        title: 'Spotify confirms Wrapped 2026 launches December 3',
        summary:
          'Spotify confirmed the Wrapped 2026 launch date as 3 December and previewed three new features: Wrapped for Artists revamp, audio-first stories, and curator-specific Wrapped pages.',
        source: 'The Verge',
        sourceUrl: 'https://www.theverge.com',
        relevanceScore: 86,
        viralPotential: 92,
        urgency: 'high',
        topicSlug: 'spotify-wrapped',
        topicLabel: 'Spotify Wrapped',
        angles: [
          {
            platform: 'twitter',
            text: "Spotify Wrapped 2026 confirmed for 3 December. Three features matter for indie artists: Wrapped for Artists revamp, audio-first stories, curator Wrapped pages. The release calendar window for impact: drop new material between 1 Oct and 15 Nov to enter the Wrapped data set.",
          },
          {
            platform: 'linkedin',
            text: "Spotify confirmed today that Wrapped 2026 launches on 3 December. Three structural changes matter for indie artists and managers planning Q4 releases: Wrapped for Artists is being rebuilt with story-format insights, audio-first stories will reduce screen-time barrier to share, and curators get their own Wrapped pages — meaning playlist curators become campaign assets in December. The release-calendar window for Wrapped impact is 1 October to 15 November. Drop after 15 November and you miss the data window. The campaign play this year layers artist + curator + audio together.",
          },
        ],
        postingWindow: 'Long tail — useful for Q4 release planning posts through November.',
      },
      {
        id: '9m2',
        title: 'Apple Music adds long-form audio essays to artist profiles',
        summary:
          'Apple Music quietly enabled long-form audio essays on artist profile pages, allowing artists to upload up to five 10-minute spoken-word pieces tied to releases.',
        source: 'MacRumors',
        sourceUrl: 'https://www.macrumors.com',
        relevanceScore: 79,
        viralPotential: 73,
        urgency: 'high',
        topicSlug: 'apple-music',
        topicLabel: 'Apple Music',
        angles: [
          {
            platform: 'twitter',
            text: "Apple Music quietly added long-form audio essays to artist profiles overnight. Five 10-min spoken-word pieces per artist. This is the first artist-controlled editorial surface on Apple Music since artist links. Worth recording one for every release.",
          },
          {
            platform: 'linkedin',
            text: "Apple Music enabled long-form audio essays on artist profile pages overnight. Up to five 10-minute spoken-word pieces, tied to releases. This is the first artist-controlled editorial surface Apple Music has shipped since the artist links update. The strategic read: Apple is positioning artist profiles as destinations, not redirects. For indie artists, the practical move is recording one short essay per release — context, intent, the song behind the song. Listeners who hit your profile from a playlist play now have a reason to stay.",
          },
        ],
        postingWindow: 'Next 5 days. Long-tail evergreen for Q4 release planning.',
      },
      {
        id: '9m3',
        title: 'UK Music publishes 2026 sector workforce report',
        summary:
          'UK Music industry body published its 2026 workforce report. Music sector contributed £7.6bn to UK economy in 2025, up from £6.7bn in 2024.',
        source: 'UK Music',
        sourceUrl: 'https://www.ukmusic.org',
        relevanceScore: 72,
        viralPotential: 68,
        urgency: 'medium',
        topicSlug: 'industry-data',
        topicLabel: 'Industry Data',
        angles: [
          {
            platform: 'twitter',
            text: 'UK Music: music sector contributed £7.6bn to UK economy in 2025, up from £6.7bn in 2024. The growth is real but uneven. Live music + sync drove the headline; streaming royalties were flat for indies.',
          },
          {
            platform: 'linkedin',
            text: 'UK Music published the 2026 workforce report today. Music sector contributed £7.6 billion to the UK economy in 2025, up from £6.7bn in 2024 — a 13 percent year-on-year increase. The honest reading underneath the headline: live music and sync drove the growth, while streaming royalties were broadly flat for independent rightsholders. The industry is bigger and more concentrated. For indie artist managers planning 2026, the data argues against any strategy that bets exclusively on streaming growth.',
          },
        ],
        postingWindow: 'Posting window 5-7 days. Quote-the-number format works.',
      },
      {
        id: '9m4',
        title: 'Ninja Tune signs distribution deal with Bandcamp',
        summary:
          'Ninja Tune signed an exclusive distribution deal with Bandcamp covering the back catalogue and future independent releases. First major-indie label to formalise the relationship since 2023.',
        source: 'FACT Magazine',
        sourceUrl: 'https://www.factmag.com',
        relevanceScore: 75,
        viralPotential: 71,
        urgency: 'medium',
        topicSlug: 'independent-labels',
        topicLabel: 'Independent Labels',
        angles: [
          {
            platform: 'twitter',
            text: 'Ninja Tune × Bandcamp distribution deal signed. First major-indie label to formalise the relationship since 2023. The signal: Bandcamp distribution is back as a credible primary, not just a long-tail surface.',
          },
          {
            platform: 'linkedin',
            text: 'Ninja Tune signed an exclusive distribution deal with Bandcamp this morning, covering the back catalogue and future independent releases. The first major-indie label to formalise the Bandcamp relationship since the platform was acquired in 2023. The strategic read: Bandcamp distribution is now credible as a primary surface, not just the long-tail merch tail. For indie label managers, the question is whether to follow — the answer depends on whether your audience already buys vinyl direct, and whether your back catalogue rights are clean.',
          },
        ],
        postingWindow: 'Next 24 hours peak.',
      },
      {
        id: '9m5',
        title: 'AIM Awards 2026 nominations close 23 May',
        summary:
          "Association of Independent Music Awards 2026 nominations closed for entry on 23 May. Eight new categories added including AI-Assisted Production and Direct-Fan Platform of the Year.",
        source: 'AIM',
        sourceUrl: 'https://aim.org.uk',
        relevanceScore: 64,
        viralPotential: 58,
        urgency: 'medium',
        topicSlug: 'awards',
        topicLabel: 'Awards',
        angles: [
          {
            platform: 'twitter',
            text: 'AIM Awards 2026 nominations close 23 May. Eight new categories including AI-Assisted Production. If your indie label or artist had a 2025 release that fits, this fortnight is the moment.',
          },
          {
            platform: 'linkedin',
            text: 'AIM Awards 2026 nominations close on 23 May. Eight new categories this year, including AI-Assisted Production and Direct-Fan Platform of the Year. For independent labels and artists with 2025 releases that align, the next fortnight is the entry window. Free to nominate, low marginal effort, asymmetric upside if you place — particularly for the new categories where the field is still forming.',
          },
        ],
        postingWindow: 'Posting window 14 days until 23 May. Reminder posts work weekly.',
      },
    ],
  },
]

export function getBriefing(date: string): Briefing | undefined {
  return briefings.find((b) => b.date === date)
}

export function listBriefings(): Briefing[] {
  return [...briefings].sort((a, b) => (a.date > b.date ? -1 : 1))
}
