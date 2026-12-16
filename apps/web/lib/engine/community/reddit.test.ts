import { describe, it, expect, vi } from 'vitest'
import { fetchRedditItems, REDDIT_PRESENCE_HEAT } from './reddit'

// Captured live from https://www.reddit.com/r/music/.rss (19 Aug 2026).
// Reddit's free feed exposes presence (title, link) but no engagement: there
// are no media:statistics / media:commentCount elements, so the items carry
// zero upvotes/comments and a fixed presence heat by design.
const realAtomFixture = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><category term="Music" label="r/Music"/><updated>2026-08-19T23:55:14+00:00</updated><icon>https://www.redditstatic.com/icon.png/</icon><id>/r/music/.rss</id><link rel="self" href="https://www.reddit.com/r/music/.rss" type="application/atom+xml" /><link rel="alternate" href="https://www.reddit.com/r/music/" type="text/html" /><subtitle>Reddit's #1 Music Community</subtitle><title>r/Music</title><entry><author><name>/u/Brucekentbatsuper</name><uri>https://www.reddit.com/user/Brucekentbatstop</uri></author><category term="Music" label="r/Music"/><content type="html">&amp;#32; submitted by &amp;#32; &lt;a href=&quot;https://www.reddit.com/user/Brucekentbatsub&quot;&gt; /u/Brucekentbatsuper &lt;/a&gt; &lt;br/&gt; &lt;span&gt;&lt;a href=&quot;https://www.ibtimes.co.uk/olivia-rodrigo-helps-fan-graduate-1815000&quot;&gt;[link]&lt;/a&gt;&lt;/span&gt; &amp;#32; &lt;span&gt;&lt;a href=&quot;https://www.reddit.com/r/Music/comments/1vsijrn/she_wanted_to_help_me_graduate_olivia_rodrigo/&quot;&gt;[comments]&lt;/a&gt;&lt;/span&gt;</content><id>t3_1vsijrn</id><link href="https://www.reddit.com/r/Music/comments/1vsijrn/she_wanted_to_help_me_graduate_olivia_rodrigo/" /><updated>2026-08-19T10:27:11+00:00</updated><published>2026-08-19T10:27:11+00:00</published><title>'She Wanted to Help Me Graduate': Olivia Rodrigo Secretly Pays Fan's $5,000 Final Semester Tuition</title></entry><entry><author><name>/u/MarvelsGrantMan136</name><uri>https://www.reddit.com/user/MarvelsGrantMan136</uri></author><content type="html">&amp;#32; submitted by &amp;#32; &lt;a href=&quot;https://www.reddit.com/user/MarvelsGrantMan136&quot;&gt; /u/MarvelsGrantMan136 &lt;/a&gt; &lt;br/&gt; &lt;span&gt;&lt;a href=&quot;https://www.nme.com/news/music/ai-detected-in-40-per-cent-of-music-released-in-july-2026-study-reveals-3963677&quot;&gt;[link]&lt;/a&gt;&lt;/span&gt; &amp;#32; &lt;span&gt;&lt;a href=&quot;https://www.reddit.com/r/Music/comments/1vsnu1o/ai_detected_in_40_of_music_released_in_july_2026/&quot;&gt;[comments]&lt;/a&gt;&lt;/span&gt;</content><id>t3_1vsnu1o</id><link href="https://www.reddit.com/r/Music/comments/1vsnu1o/ai_detected_in_40_of_music_released_in_july_2026/" /><updated>2026-08-19T14:20:54+00:00</updated><published>2026-08-19T14:20:54+00:00</published><title>AI detected in 40% of music released in July 2026</title></entry></feed>`

describe('fetchRedditItems', () => {
  it('parses a real subreddit feed into items with titles and urls', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(realAtomFixture, { status: 200 })))
    const items = await fetchRedditItems('music')
    expect(items.length).toBe(2)
    expect(items[0].title).toContain('Olivia Rodrigo')
    expect(items[0].url).toContain('reddit.com/r/Music/comments/1vsijrn')
    vi.unstubAllGlobals()
  })

  it('marks every item as presence-only with a fixed heat, no engagement', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(realAtomFixture, { status: 200 })))
    const items = await fetchRedditItems('music')
    for (const item of items) {
      expect(item.upvotes).toBe(0)
      expect(item.comments).toBe(0)
      expect(item.presenceHeat).toBe(REDDIT_PRESENCE_HEAT)
    }
    vi.unstubAllGlobals()
  })

  it('requests the .rss feed for the given subreddit serially', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(realAtomFixture, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchRedditItems('indieheads')
    const calledUrl = String(fetchMock.mock.calls[0][0])
    expect(calledUrl).toContain('indieheads')
    expect(calledUrl).toContain('.rss')
    vi.unstubAllGlobals()
  })

  it('returns an empty list when the feed fetch returns non-2xx', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('rate limited', { status: 429 })))
    const items = await fetchRedditItems('music')
    expect(items).toEqual([])
    vi.unstubAllGlobals()
  })
})