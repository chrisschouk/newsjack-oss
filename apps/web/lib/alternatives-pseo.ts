/**
 * Programmatic SEO content for /alternatives/[competitor].
 *
 * Distilled B2B comparison data between NewsJack and generic/adjacent alternatives.
 * Tuned for music PR agencies, record labels, and independent artists.
 *
 * Every figure here must be checkable in the repo: cadences against vercel.json,
 * prices against PRICING_TIERS in lib/landing-copy.ts. Feed counts are derived
 * from SOURCES so they cannot drift when a feed is added or dropped.
 */

import { SOURCES } from '@/lib/engine/sources'

// Some feeds serve more than one industry, so count distinct URLs.
export const SOURCE_COUNTS = {
  feeds: new Set(Object.values(SOURCES).flatMap((list) => list.map((s) => s.url))).size,
  musicFeeds: SOURCES.music.length,
  industries: Object.keys(SOURCES).length,
}

const { feeds, musicFeeds, industries } = SOURCE_COUNTS

export interface ComparisonCriterion {
  feature: string
  newsjack: string
  competitor: string
}

export interface NewsjackCompetitorStat {
  label: string
  value: string
  description: string
}

export interface NewsjackCompetitor {
  slug: string
  name: string
  title: string
  metaDescription: string
  heading: string
  subhead: string
  intro: string
  verdict: string
  criteria: ComparisonCriterion[]
  faqs: Array<{ question: string; answer: string }>
  related: string[]
  stats: NewsjackCompetitorStat[]
}

export const NEWSJACK_COMPETITORS: NewsjackCompetitor[] = [
  {
    slug: 'google-alerts',
    name: 'Google Alerts',
    title: 'Google Alerts Alternative for Music PR',
    metaDescription:
      'How NewsJack compares with Google Alerts for music PR and independent labels. Curated music feeds, relevance scoring and drafted posts, against a list of links.',
    heading: 'NewsJack vs Google Alerts',
    subhead: 'Curated music-industry feeds and drafted posts, against a list of keyword matches.',
    intro: `Google Alerts is a free, simple way to monitor a search query. For music PR, it tends to become a daily chore: every page that matches the keyword arrives, with no judgement about whether it matters, and the reading and writing are still yours. NewsJack starts from a curated list instead. Its music lane watches ${musicFeeds} feeds, including Music Business Worldwide, Music Ally, Pitchfork, NME, the Spotify and YouTube newsrooms, and UK regulators such as the CMA and the IPO. Every story is scored for relevance to your industry, and you can turn the ones worth acting on into a draft post in your voice.`,
    verdict:
      'Google Alerts is fine for tracking mentions of a name when timing does not matter. For newsjacking, where the value is a sharp take while the story is still moving, it leaves the filtering and the writing to you. NewsJack does the monitoring and the first pass of filtering, and drafts the post, so your time goes on choosing the angle.',
    stats: [
      {
        label: 'Curated feeds',
        value: String(feeds),
        description: `Feeds across ${industries} industries, ${musicFeeds} of them in the music lane. No open web crawl.`,
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'The scanner checks every feed every five minutes.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'The day’s scored stories and angles, sent to your inbox each morning.',
      },
    ],
    criteria: [
      {
        feature: 'Source Focus',
        newsjack: `A curated list of ${feeds} feeds: music trade press, platform newsrooms, regulators and targeted Google News queries.`,
        competitor:
          'The whole public web index, so forum posts, scraper sites and unrelated pages can match.',
      },
      {
        feature: 'Curation & Filtering',
        newsjack:
          'Every story gets a relevance score for your industry. Stories below the threshold are not stored.',
        competitor:
          'None. Every page that matches your keyword query can trigger an alert, regardless of authority.',
      },
      {
        feature: 'Jack Creation',
        newsjack:
          'Drafts posts for LinkedIn, Twitter threads and newsletters, in your voice on paid plans.',
        competitor: 'A link and a snippet. You read, analyse and write the post yourself.',
      },
      {
        feature: 'Delivery & Timing',
        newsjack:
          'Feeds are scanned every five minutes, and the morning briefing goes out at 07:20 UTC.',
        competitor: 'As it happens, once a day or once a week, as a list of links.',
      },
    ],
    faqs: [
      {
        question: 'Is Google Alerts completely free?',
        answer:
          'Yes, Google Alerts is free. The cost is the time spent filtering results, reading articles and writing the posts yourself. NewsJack has a free plan too, with one jack a day on one industry, so you can compare the two on your own workload.',
      },
      {
        question: 'Can I import my Google Alerts keywords into NewsJack?',
        answer:
          'There is no direct import. On Creator plans and above you can add up to 25 custom keywords in the dashboard, and every plan lets you set a focus for each industry you monitor.',
      },
    ],
    related: ['mention', 'buzzsumo', 'meltwater'],
  },
  {
    slug: 'buzzsumo',
    name: 'BuzzSumo',
    title: 'BuzzSumo Alternative for Music PR',
    metaDescription:
      'Looking for a music-focused BuzzSumo alternative? Compare features, pricing and workflows for music PR and independent labels.',
    heading: 'NewsJack vs BuzzSumo',
    subhead: 'Music-industry news monitoring, priced for independents.',
    intro:
      'BuzzSumo is a broad platform for tracking viral web content, backlinks and search trends. It is built for marketing departments across every industry, priced accordingly, and it leaves the reaction post for you to write. For independent labels, music marketers and boutique PR agencies, that is a lot of tool for one job. NewsJack does that one job for music: it watches music-industry sources, scores each story for relevance, and drafts the post. The free plan costs nothing, and Creator is £9 a month.',
    verdict:
      'If you run marketing for consumer brands across several industries and need backlink and influencer data, BuzzSumo covers far more ground. If you run a music roster, an independent label or a music PR agency, NewsJack covers the part you use daily, the news and the post, at a price that suits a small team.',
    stats: [
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no end date.',
      },
      {
        label: 'Creator plan',
        value: '£9/mo',
        description: '20 jacks a day across three industries, with your own voice profile.',
      },
      {
        label: 'Music-lane feeds',
        value: String(musicFeeds),
        description: 'Trade press, platform newsrooms, regulators and topic queries.',
      },
    ],
    criteria: [
      {
        feature: 'Pricing',
        newsjack: 'A free plan with one jack a day. Paid plans from £9 a month (Creator).',
        competitor: 'Plans priced for marketing teams working across many industries.',
      },
      {
        feature: 'Industry Fit',
        newsjack:
          'Built for music: trade press, label and distribution news, platform updates, live and sync.',
        competitor: 'A general marketing tool covering every industry.',
      },
      {
        feature: 'Post Formatting',
        newsjack: 'Drafts posts formatted for LinkedIn, Twitter threads and newsletters.',
        competitor: 'Shows engagement data, but does not draft the post or suggest the hook.',
      },
      {
        feature: 'Workflow Curation',
        newsjack: 'Paid plans include a morning briefing email, so the day’s stories come to you.',
        competitor: 'You log in to a dashboard and run your own searches.',
      },
    ],
    faqs: [
      {
        question: 'Why is BuzzSumo priced higher?',
        answer:
          'BuzzSumo serves marketing teams that need backlink profiles and influencer lists across all industries. NewsJack covers one industry and one job, which keeps the price low.',
      },
      {
        question: 'Do I have to pay to try NewsJack?',
        answer:
          'No. The free plan gives you one jack a day on one industry, with no card and no end date. Paid plans bill monthly from the day you start and you can cancel any time.',
      },
    ],
    related: ['mention', 'google-alerts', 'meltwater'],
  },
  {
    slug: 'submithub',
    name: 'SubmitHub',
    title: 'SubmitHub Alternative for Music PR',
    metaDescription:
      'Looking for a SubmitHub alternative that builds curator relationships instead of paying for cold pitches? Compare organic newsjacking with pay-per-pitch submission.',
    heading: 'NewsJack vs SubmitHub',
    subhead:
      'Earn attention by joining the conversation, instead of paying for cold curator pitches.',
    intro:
      'SubmitHub is a widely used service for sending finished songs to bloggers, playlist curators and influencers. It is transactional: you pay for a curator to listen and respond, and many submissions are declined. NewsJack is a different kind of tool. It monitors music-industry news and drafts timely posts, so you can comment on stories while they are live. The aim is for writers and curators to see you as someone worth hearing from, before you ever pitch them.',
    verdict:
      'SubmitHub is useful for putting a new release in front of many curators quickly. NewsJack is for the time between releases: regular, timely comment on music news that builds a presence writers and curators recognise. They solve different problems, and many teams will use both.',
    stats: [
      {
        label: 'Drafts on Creator',
        value: '20/day',
        description: 'Jacks a day included in the £9 Creator plan. No per-pitch fees.',
      },
      {
        label: 'Post formats',
        value: '3',
        description: 'LinkedIn posts, Twitter threads and newsletter sections.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description: 'Scored stories and suggested angles in your inbox each morning.',
      },
    ],
    criteria: [
      {
        feature: 'Outreach Model',
        newsjack:
          'Organic newsjacking: taking part in live industry conversations to earn reach and coverage.',
        competitor:
          'Pay per pitch: paying curators directly to listen to and respond to your tracks.',
      },
      {
        feature: 'Relationship Style',
        newsjack: 'Context-led. Curators and writers see your takes before they see a pitch.',
        competitor: 'Transactional. Curators are paid to accept or decline submissions.',
      },
      {
        feature: 'Outcomes',
        newsjack: 'A steady public record of timely, informed comment that builds over months.',
        competitor:
          'Placements or feedback tied to a single release. Attention resets once the cycle ends.',
      },
      {
        feature: 'Pricing Model',
        newsjack: 'A flat monthly subscription, so the cost does not grow with each release.',
        competitor: 'Credit-based pay as you go, which adds up across multiple releases.',
      },
    ],
    faqs: [
      {
        question: 'Can I use NewsJack and SubmitHub together?',
        answer:
          'Yes. They do different jobs. SubmitHub handles release-day submissions, and NewsJack keeps your artists in the conversation between releases.',
      },
      {
        question: 'Does NewsJack guarantee music placements?',
        answer:
          'No. NewsJack is a monitoring and drafting tool. It helps you find live stories and draft your take, but results depend on the quality of your angles.',
      },
    ],
    related: ['muck-rack', 'prowly', 'google-alerts'],
  },
  {
    slug: 'meltwater',
    name: 'Meltwater',
    title: 'Meltwater Alternative for Music PR',
    metaDescription:
      'How NewsJack compares with Meltwater for music publicists, independent labels and artist managers. Music-industry news and drafted posts, against an enterprise media intelligence suite.',
    heading: 'NewsJack vs Meltwater',
    subhead: 'Music-industry news and a drafted take, against a full media intelligence suite.',
    intro: `Meltwater is a media intelligence platform for communications teams. It covers media monitoring, social listening, a media relations database and influencer marketing, with tailored pricing agreed through its sales team. For a corporate comms department that breadth is the point. For a music publicist, an independent label or an artist manager, the daily job is narrower. You need to know what moved in the music business this morning and say something sharp about it before the moment passes. NewsJack does that job. It watches ${musicFeeds} music-industry feeds every five minutes, scores each story for relevance, and drafts the post in your voice.`,
    verdict:
      'Meltwater monitors far more media than NewsJack, adds social listening and a contacts database, and reports on coverage at a depth NewsJack does not attempt. If you run comms for a large brand, that is the tool. If you work in music and want timely comment on industry news without an enterprise contract, NewsJack covers that one job, with a free plan to try it.',
    stats: [
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no sales call.',
      },
      {
        label: 'Music-lane feeds',
        value: String(musicFeeds),
        description: 'Trade press, platform newsrooms, regulators and topic queries.',
      },
      {
        label: 'Scan cadence',
        value: '5 min',
        description: 'The scanner checks every feed every five minutes.',
      },
    ],
    criteria: [
      {
        feature: 'Scope',
        newsjack: `Industry news from a curated list of ${feeds} feeds across ${industries} industries, with music as its own lane.`,
        competitor:
          'Media monitoring, social listening, a media relations database and influencer marketing in one suite.',
      },
      {
        feature: 'Pricing',
        newsjack:
          'Published prices. Free at £0, Creator at £9 a month, Pro at £29 a month. Sign up without a sales call.',
        competitor: 'Tailored pricing. You request a quote from the sales team.',
      },
      {
        feature: 'Output',
        newsjack: 'A drafted post for LinkedIn, a Twitter thread or a newsletter, ready to edit.',
        competitor: 'Coverage data, alerts and reports. Writing the reaction is up to you.',
      },
      {
        feature: 'Industry Fit',
        newsjack:
          'Music trade press, platform newsrooms and UK regulators, scored for relevance to your industry.',
        competitor: 'Built for comms teams in any industry, configured around your own searches.',
      },
    ],
    faqs: [
      {
        question: 'Is NewsJack a replacement for Meltwater?',
        answer:
          'Not for every team. NewsJack does not offer social listening, a contacts database or coverage reporting. It replaces the part of the day where you scan music news and write a timely post about it.',
      },
      {
        question: 'Do I need to talk to sales to use NewsJack?',
        answer:
          'No. The free plan gives you one jack a day on one industry, with no card. Creator is £9 a month and Pro is £29 a month, and you can cancel any time.',
      },
    ],
    related: ['muck-rack', 'mention', 'prowly'],
  },
  {
    slug: 'muck-rack',
    name: 'Muck Rack',
    title: 'Muck Rack Alternative for Music PR',
    metaDescription:
      'How NewsJack compares with Muck Rack for music publicists, independent labels and artist managers. Daily music-industry commentary, against a journalist database and PR suite.',
    heading: 'NewsJack vs Muck Rack',
    subhead: 'Something worth saying every day, alongside the journalist database you pitch from.',
    intro: `Muck Rack is a PR platform built around its media database. PR teams use it to find journalists and outlets, build media lists, pitch, monitor coverage and report on results, and journalists keep their own profiles there for free. Pricing is a custom proposal based on your team. NewsJack does not try to be any of that. It is for the publicist, label or artist manager who wants a steady public voice on music-industry news. It scans ${musicFeeds} music feeds every five minutes, scores each story, and drafts a post you can edit and publish, so writers know your name before your pitch arrives.`,
    verdict:
      'Muck Rack has the journalist database, the pitching workflow and the coverage reporting, and NewsJack has none of them. If your job is getting a release in front of the right writers, Muck Rack is the stronger tool. NewsJack is for the days between campaigns, keeping your artists and your label in the conversation. Many music PR teams will want both.',
    stats: [
      {
        label: 'Creator plan',
        value: '£9/mo',
        description: '20 jacks a day across three industries, with your own voice profile.',
      },
      {
        label: 'Post formats',
        value: '3',
        description: 'LinkedIn posts, Twitter threads and newsletter sections.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description:
          'Scored stories and suggested angles in your inbox each morning on paid plans.',
      },
    ],
    criteria: [
      {
        feature: 'Core Job',
        newsjack: 'Spot live music-industry stories and draft your take on them.',
        competitor:
          'Find journalists and outlets, pitch them, and monitor and report on the coverage.',
      },
      {
        feature: 'Journalist Contacts',
        newsjack: 'None. NewsJack does not hold contact details or send pitches.',
        competitor: 'A media database with journalist profiles that reporters maintain themselves.',
      },
      {
        feature: 'Pricing',
        newsjack: 'A free plan, then £9 or £29 a month, published on the pricing page.',
        competitor: 'Custom proposals based on team size and modules, arranged through a demo.',
      },
      {
        feature: 'Music Focus',
        newsjack: `A dedicated music lane of ${musicFeeds} feeds, from trade press to platform newsrooms.`,
        competitor: 'Covers every beat and industry, for PR teams of any kind.',
      },
    ],
    faqs: [
      {
        question: 'Does NewsJack have a journalist database?',
        answer:
          'No. NewsJack monitors music-industry news and drafts posts. For finding and pitching journalists, a database such as Muck Rack does that job.',
      },
      {
        question: 'Can NewsJack and Muck Rack work together?',
        answer:
          'Yes. Use Muck Rack to build lists and pitch a release, and NewsJack to keep posting timely comment on music news, so writers already recognise the name in their inbox.',
      },
    ],
    related: ['prowly', 'meltwater', 'submithub'],
  },
  {
    slug: 'mention',
    name: 'Mention',
    title: 'Mention Alternative for Music PR',
    metaDescription:
      'How NewsJack compares with Mention for music publicists, independent labels and artist managers. Music-industry news to comment on, against brand mention monitoring.',
    heading: 'NewsJack vs Mention',
    subhead: 'The music news worth reacting to, as well as what people say about you.',
    intro: `Mention is a media monitoring and social listening tool. It tracks mentions of a brand or topic across social platforms, news, blogs, forums and review sites, with sentiment analysis and competitor tracking. That answers the question of what people are saying about you. NewsJack answers a different one, which is what is happening in the music business that you should have a view on. It watches ${musicFeeds} music-industry feeds every five minutes, keeps stories that score at least 0.4 for relevance, and drafts the post in your voice.`,
    verdict:
      'Mention covers social platforms and review sites that NewsJack does not watch, and it is the better tool for tracking an artist’s or label’s own name. NewsJack is for joining the wider industry conversation with a drafted take. If you want both visibility and a voice, they sit side by side.',
    stats: [
      {
        label: 'Relevance floor',
        value: '0.4',
        description: 'Stories scoring below 0.4 for your industry are not stored.',
      },
      {
        label: 'Curated feeds',
        value: String(feeds),
        description: `Feeds across ${industries} industries, ${musicFeeds} of them in the music lane.`,
      },
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no end date.',
      },
    ],
    criteria: [
      {
        feature: 'What It Watches',
        newsjack:
          'Music-industry news from a curated list of trade press, newsrooms and regulators.',
        competitor:
          'Mentions of your keywords across social platforms, news, blogs, forums and review sites.',
      },
      {
        feature: 'Filtering',
        newsjack: 'Each story is scored for relevance to your industry before it reaches you.',
        competitor: 'Matches on your chosen keywords, with sentiment analysis on the results.',
      },
      {
        feature: 'Output',
        newsjack: 'A drafted post for LinkedIn, a Twitter thread or a newsletter.',
        competitor: 'A feed of mentions and reports. The response is yours to write.',
      },
      {
        feature: 'Custom Keywords',
        newsjack: 'Up to 25 custom keywords on Creator and above, alongside the curated feeds.',
        competitor: 'Keyword monitoring is the core of the product.',
      },
    ],
    faqs: [
      {
        question: 'Can NewsJack track mentions of my artist on social media?',
        answer:
          'No. NewsJack reads curated news feeds, not social platforms. For tracking an artist’s name across social and review sites, a listening tool such as Mention is built for that.',
      },
      {
        question: 'Can I try NewsJack before paying?',
        answer:
          'Yes. The free plan gives you one jack a day on one industry, with no card and no end date. Creator is £9 a month when you want more.',
      },
    ],
    related: ['google-alerts', 'meltwater', 'buzzsumo'],
  },
  {
    slug: 'prowly',
    name: 'Prowly',
    title: 'Prowly Alternative for Music PR',
    metaDescription:
      'How NewsJack compares with Prowly for music publicists, independent labels and artist managers. Daily music-industry commentary, against a PR platform for outreach.',
    heading: 'NewsJack vs Prowly',
    subhead: 'A drafted take on today’s music news, next to the platform you pitch from.',
    intro: `Prowly is a PR platform, now part of Semrush. It combines a media database of outlets and journalist profiles, email pitching with engagement tracking, media monitoring across news, blogs and forums, and AI help with drafting press releases and pitches. It is built around outreach. NewsJack is built around commentary. For a music publicist, an independent label or an artist manager, it watches ${musicFeeds} music-industry feeds every five minutes, scores each story for relevance, and drafts a post you can publish while the story is still live.`,
    verdict:
      'Prowly covers the outreach side of PR, from finding the right journalist to tracking whether a pitch landed, and NewsJack does none of that. NewsJack covers the public side, giving your label or your artists a regular, informed voice on music news. If you pitch, Prowly or a tool like it earns its place. If you want to be part of the conversation every day, NewsJack does that for a small monthly price.',
    stats: [
      {
        label: 'Free plan',
        value: '£0',
        description: 'One jack a day on one industry. No card, no end date.',
      },
      {
        label: 'Pro plan',
        value: '£29/mo',
        description: 'Ten industries and full API access.',
      },
      {
        label: 'Morning briefing',
        value: '07:20 UTC',
        description:
          'Scored stories and suggested angles in your inbox each morning on paid plans.',
      },
    ],
    criteria: [
      {
        feature: 'Core Job',
        newsjack: 'Commentary. Find live music stories and draft your take on them.',
        competitor:
          'Outreach. Find journalists, pitch them, track engagement and monitor coverage.',
      },
      {
        feature: 'Media Contacts',
        newsjack: 'None. NewsJack does not hold contact details or send emails to journalists.',
        competitor: 'A media database of outlets and journalist profiles, with email pitching.',
      },
      {
        feature: 'Drafting',
        newsjack:
          'Posts for LinkedIn, Twitter threads and newsletters, in your voice on paid plans.',
        competitor: 'AI help drafting pitch emails and press releases.',
      },
      {
        feature: 'Music Focus',
        newsjack: `A dedicated music lane of ${musicFeeds} feeds, scored for relevance to your industry.`,
        competitor: 'A general PR platform for teams in any industry.',
      },
    ],
    faqs: [
      {
        question: 'Does NewsJack write press releases?',
        answer:
          'No. NewsJack drafts short commentary posts on live industry news, for LinkedIn, Twitter threads and newsletters. Press releases and pitch emails are what PR platforms such as Prowly are built for.',
      },
      {
        question: 'Which should a small music PR team start with?',
        answer:
          'It depends on the gap. If you lack journalist contacts and a pitching workflow, start with a PR platform. If you have contacts but struggle to post regularly about the industry, NewsJack’s free plan is a quick way to find out whether it helps.',
      },
    ],
    related: ['muck-rack', 'meltwater', 'submithub'],
  },
]

export function getCompetitor(slug: string): NewsjackCompetitor | undefined {
  return NEWSJACK_COMPETITORS.find((c) => c.slug === slug)
}
