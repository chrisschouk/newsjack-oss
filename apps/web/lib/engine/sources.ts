import type { IndustrySlug } from '@/lib/domain/industries'

// RSS/Atom news sources by industry.
//
// Kept in its own module so the feed list is easy to audit and extend without
// touching scan logic. The scanner fetches each feed independently and skips any
// that fail (non-200, unparseable), so adding a feed here is low-risk: a dead
// feed simply yields no stories rather than breaking the scan.
//
// Typed `Record<IndustrySlug, Source[]>`, so an industry added to
// lib/domain/industries.ts and not given feeds here is a typecheck failure
// rather than a slug that quietly scans nothing.
//
// Every URL below was probed live on 1 Sep 2026: HTTP 200, with a body containing
// a parseable <rss>, <feed> or <rdf:RDF> root. Re-probe before assuming a silent
// feed is a scanner bug rather than a dead publisher.
//
// That probe found six of sixty-nine broken, and the list of six did not match the
// list anyone had written down. The Quietus and Marketing Week, both recorded as
// dead, are fine. Three that nobody had noticed were not. Re-probe, do not inherit
// a list.
//
// Four were removed rather than repaired:
//
//   - Hypebot (both entries). 404 on /feed/, /hypebot/feed, /hypebot/rss.xml, the
//     no-www host and ?feed=rss2. The feed is gone, not moved.
//   - Digital Music News. 403 to any request we make.
//   - Inside Radio. 429 to our User-Agent and to no User-Agent, but 302 to a
//     browser's. That is a publisher declining to be read by bots, and the fix is
//     to ask them rather than to dress up as Chrome, so it stays out.
//
// Three had simply moved and were repointed: Social Media Today to /feeds/news/,
// Content Marketing Institute to /rss.xml, Sounds Profitable to /feed/.
//
// The Quietus (https://thequietus.com/feed) was removed on 5 November 2026. It has
// answered 403 to Vercel's IPs since June 2026, 2,141 failed fetches in the
// production logs, while serving fine to residential IPs the same day. The block
// is on our egress, not the feed, so it comes back if that changes. Recheck in
// December 2026.
//
// Nineteen feeds were added on 23 December 2026, picked from 62 free candidates
// fetched with the scanner's User-Agent: each returned a parseable feed, had
// posted in the last week and sends a real summary, which Google News does not.
// Billboard, Billboard Business and Variety Music were already read for other
// industries and now reach music readers too. The probe ran from a home
// connection, so watch the scan logs for publishers that refuse Vercel's IPs.
//
// Marketing Week, Search Engine Land (both 403) and VentureBeat (429) were
// removed on 25 December 2026. They refused every scan from Vercel, and a home
// connection too when tried on 23 December, so this is not only our egress.
//
// Three kinds of source live here, all of them plain RSS or Atom:
//
//   1. Trade press. What the industry reads. Necessary, but every competitor has
//      the same feeds, so it is the slowest lane.
//   2. Primary sources. Platform newsrooms, regulators, insolvency notices. These
//      are what the trade press reads, so a story here surfaces before it is
//      written up. For a product that sells posting first, this is the lane that
//      matters.
//   3. Google News queries. `news.google.com/rss/search?q=...` needs no key and
//      turns any phrase into a feed, which covers topics no single publication
//      owns. `when:2d` keeps the window tight.
//
// Reddit is deliberately absent. `/r/<sub>/new.rss` returns valid Atom, but Reddit
// rate-limits hard: six sequential requests from one IP returned 429, and this scan
// runs every five minutes from shared Vercel IPs. It needs its own slower cadence
// and a cache before it can be a source here. Reddit's `.json` endpoint is 403
// regardless of User-Agent, so `.rss` is the only viable door.
//
// Bluesky's public search API returned 403 on probe and is not included.

export interface Source {
  name: string
  url: string
}

export const SOURCES: Record<IndustrySlug, Source[]> = {
  music: [
    // Trade press
    { name: 'Music Business Worldwide', url: 'https://www.musicbusinessworldwide.com/feed/' },
    { name: 'Music Ally', url: 'https://musically.com/feed/' },
    { name: 'Complete Music Update', url: 'https://completemusicupdate.com/feed/' },
    { name: 'Pitchfork News', url: 'https://pitchfork.com/rss/news/' },
    { name: 'NME', url: 'https://www.nme.com/feed' },
    { name: 'Stereogum', url: 'https://www.stereogum.com/feed/' },
    { name: 'Consequence', url: 'https://consequence.net/feed/' },
    { name: 'Brooklyn Vegan', url: 'https://www.brooklynvegan.com/feed/' },
    { name: 'Mixmag', url: 'https://mixmag.net/rss.xml' },
    { name: 'DJ Mag', url: 'https://djmag.com/rss.xml' },
    { name: 'Attack Magazine', url: 'https://www.attackmagazine.com/feed/' },
    { name: 'MusicRadar', url: 'https://www.musicradar.com/feeds/all' },
    { name: 'Billboard', url: 'https://www.billboard.com/feed/' },
    { name: 'Billboard Business', url: 'https://www.billboard.com/c/business/feed/' },
    { name: 'Variety Music', url: 'https://variety.com/v/music/feed/' },
    { name: 'Rolling Stone Music', url: 'https://www.rollingstone.com/music/feed/' },
    { name: 'The Guardian Music', url: 'https://www.theguardian.com/music/rss' },
    { name: 'The Line of Best Fit', url: 'https://www.thelineofbestfit.com/feed' },
    { name: 'MusicTech', url: 'https://musictech.com/feed/' },
    { name: 'TorrentFreak', url: 'https://torrentfreak.com/feed/' },
    { name: 'The Trichordist', url: 'https://thetrichordist.com/feed/' },

    // Primary: the platforms themselves
    { name: 'Spotify Newsroom', url: 'https://newsroom.spotify.com/feed/' },
    { name: 'Spotify Engineering', url: 'https://engineering.atspotify.com/feed/' },
    { name: 'Apple Newsroom', url: 'https://www.apple.com/newsroom/rss-feed.rss' },
    { name: 'YouTube Blog', url: 'https://blog.youtube/rss/' },
    { name: 'Bandcamp Daily', url: 'https://daily.bandcamp.com/feed' },
    { name: 'Deezer Newsroom', url: 'https://newsroom-deezer.com/feed/' },

    // Primary: the charts and streaming data other outlets quote
    { name: 'Luminate', url: 'https://luminatedata.com/feed/' },
    { name: 'Chartmetric', url: 'https://hmc.chartmetric.com/rss/' },

    // Primary: trade bodies
    { name: 'UK Music', url: 'https://www.ukmusic.org/feed/' },
    { name: 'RIAA', url: 'https://www.riaa.com/feed/' },
    { name: 'IMPALA', url: 'https://www.impalamusic.org/feed/' },

    // Primary: regulators, rulings, company distress
    { name: 'US Copyright Office', url: 'https://www.copyright.gov/rss/newsnet.xml' },
    {
      name: 'CMA',
      url: 'https://www.gov.uk/government/organisations/competition-and-markets-authority.atom',
    },
    {
      name: 'UK IPO',
      url: 'https://www.gov.uk/government/organisations/intellectual-property-office.atom',
    },
    {
      name: 'DCMS',
      url: 'https://www.gov.uk/government/organisations/department-for-digital-culture-media-sport.atom',
    },
    {
      name: 'Gazette (insolvency)',
      url: 'https://www.thegazette.co.uk/insolvency/notice/data.feed',
    },

    // Topic queries: no single publication owns these
    {
      name: 'Google News: music industry',
      url: 'https://news.google.com/rss/search?q=%22music+industry%22+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
    {
      name: 'Google News: record label',
      url: 'https://news.google.com/rss/search?q=%22record+label%22+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
    {
      name: 'Google News: streaming royalties',
      url: 'https://news.google.com/rss/search?q=%22streaming+royalties%22+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
    {
      name: 'Google News: music copyright lawsuit',
      url: 'https://news.google.com/rss/search?q=music+copyright+lawsuit+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
    {
      name: 'Google News: Spotify artists',
      url: 'https://news.google.com/rss/search?q=spotify+artists+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
  ],
  tech: [
    { name: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
    { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
    { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
    { name: 'Hacker News', url: 'https://hnrss.org/newest?points=100' },
    { name: 'Wired', url: 'https://www.wired.com/feed/rss' },
    { name: 'MIT Technology Review', url: 'https://www.technologyreview.com/feed/' },
    { name: 'Engadget', url: 'https://www.engadget.com/rss.xml' },
    { name: '404 Media', url: 'https://www.404media.co/rss/' },
  ],
  marketing: [
    { name: 'Social Media Today', url: 'https://www.socialmediatoday.com/feeds/news/' },
    { name: 'Content Marketing Institute', url: 'https://contentmarketinginstitute.com/rss.xml' },
    { name: 'Search Engine Journal', url: 'https://www.searchenginejournal.com/feed/' },
    { name: 'Marketing Dive', url: 'https://www.marketingdive.com/feeds/news/' },
    { name: 'Meta Newsroom', url: 'https://about.fb.com/news/feed/' },
    { name: 'Digiday', url: 'https://digiday.com/feed/' },
    { name: 'Buffer', url: 'https://buffer.com/resources/rss/' },
  ],
  'live-touring': [
    { name: 'IQ Magazine', url: 'https://www.iq-mag.net/feed/' },
    { name: 'Access All Areas', url: 'https://accessaa.co.uk/feed/' },
    { name: 'Billboard', url: 'https://www.billboard.com/feed/' },
    { name: 'Pollstar', url: 'https://news.pollstar.com/feed/' },
    { name: 'Billboard Business', url: 'https://www.billboard.com/c/business/feed/' },
    { name: 'Variety Music', url: 'https://variety.com/v/music/feed/' },
    { name: 'TicketNews', url: 'https://www.ticketnews.com/feed/' },
    { name: 'Festival Insights', url: 'https://www.festivalinsights.com/feed/' },
    {
      name: 'Gazette (insolvency)',
      url: 'https://www.thegazette.co.uk/insolvency/notice/data.feed',
    },
    {
      name: 'Google News: tours off',
      url: 'https://news.google.com/rss/search?q=tour+cancelled+OR+postponed+music+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
  ],
  'sync-licensing': [
    { name: 'Music Connection', url: 'https://www.musicconnection.com/feed/' },
    {
      name: 'Music Business Worldwide (Sync)',
      url: 'https://www.musicbusinessworldwide.com/category/sync/feed/',
    },
    { name: 'Billboard Business', url: 'https://www.billboard.com/c/business/feed/' },
    { name: 'Hollywood Reporter Music', url: 'https://www.hollywoodreporter.com/c/music/feed/' },
    { name: 'Film Music Reporter', url: 'https://filmmusicreporter.com/feed/' },
    { name: 'US Copyright Office', url: 'https://www.copyright.gov/rss/newsnet.xml' },
    {
      name: 'UK IPO',
      url: 'https://www.gov.uk/government/organisations/intellectual-property-office.atom',
    },
    {
      name: 'Google News: sync licensing',
      url: 'https://news.google.com/rss/search?q=%22sync+licensing%22+OR+%22music+supervisor%22+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
  ],
  'radio-podcast': [
    { name: 'Podnews', url: 'https://podnews.net/rss' },
    { name: 'Radio World', url: 'https://www.radioworld.com/feed' },
    { name: 'RadioInsight', url: 'https://www.radioinsight.com/feed/' },
    { name: 'RAIN News', url: 'https://rainnews.com/feed/' },
    { name: 'Radio Ink', url: 'https://radioink.com/feed/' },
    { name: 'Sounds Profitable', url: 'https://www.soundsprofitable.com/feed/' },
    { name: 'RadioToday', url: 'https://radiotoday.co.uk/feed/' },
    {
      name: 'Google News: podcast business',
      url: 'https://news.google.com/rss/search?q=%22podcast+advertising%22+OR+%22podcast+network%22+when:2d&hl=en-GB&gl=GB&ceid=GB:en',
    },
  ],
}
