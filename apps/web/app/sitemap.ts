import type { MetadataRoute } from 'next'
import { NEWSJACK_AUDIENCES } from '@/lib/newsjacking-pseo'
import { NEWSJACK_COMPETITORS } from '@/lib/alternatives-pseo'

// Static pages carry no lastModified. Every entry used to be stamped with the
// time of the request, so the sitemap claimed the whole site had changed every
// time a crawler fetched it, and a lastmod that is always "now" is one Google
// says it stops trusting.
//
// Dated /briefings/<date> pages are deliberately excluded (TOT-475, 9 Sep
// 2026): they carry `robots: noindex, follow` because every one shares the
// same boilerplate intro sentence and per-story "Posting window" line, which
// reads as thin, near-duplicate content at the ~100-page scale this list
// reaches. Listing noindexed URLs in the sitemap sends a mixed signal and
// spends crawl budget Google should spend on pages we want indexed. The
// /briefings index itself stays indexable and links every date.
//
// This no longer touches the database, so it cannot fail the way a Supabase
// read can — every entry here is a static, compiled-in list.
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://newsjack.cc'

  const newsjackingEntries: MetadataRoute.Sitemap = NEWSJACK_AUDIENCES.map((a) => ({
    url: `${baseUrl}/newsjacking/${a.slug}`,
    changeFrequency: 'monthly',
    priority: 0.8,
  }))

  const alternativesEntries: MetadataRoute.Sitemap = NEWSJACK_COMPETITORS.map((c) => ({
    url: `${baseUrl}/alternatives/${c.slug}`,
    changeFrequency: 'monthly',
    priority: 0.8,
  }))

  return [
    { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
    { url: `${baseUrl}/newsjacking`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/newsjacking/examples`, changeFrequency: 'monthly', priority: 0.8 },
    ...newsjackingEntries,
    { url: `${baseUrl}/pricing`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${baseUrl}/briefings`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/free-playbook`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${baseUrl}/roast`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/about`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/terms`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/alternatives`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/mcp`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/docs/mcp`, changeFrequency: 'weekly', priority: 0.8 },
    ...alternativesEntries,
  ]
}
