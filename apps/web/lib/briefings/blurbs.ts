/**
 * A sentence of news under each briefing headline.
 *
 * A story whose feed sent no real summary gets the description its publisher
 * wrote for link previews. Where there is none the blurb stays empty: the
 * headline alone is better than the headline twice, and a sentence written by
 * a model from the headline alone would be a guess.
 */

import { fetchArticleText, type ArticleText } from '@/lib/briefings/article-text'
import { usefulSummary } from '@/lib/summary'

interface BlurbStory {
  url: string
  title: string
  summary?: string | null
}

/**
 * Google News links open a Google page rather than the article, and that
 * page's description advertises Google News.
 */
function isAggregatorLink(url: string): boolean {
  return URL.canParse(url) && new URL(url).hostname === 'news.google.com'
}

export async function withArticleBlurbs<T extends BlurbStory>(
  stories: T[],
  fetchArticle: (url: string) => Promise<ArticleText> = fetchArticleText
): Promise<T[]> {
  return Promise.all(
    stories.map(async (story) => {
      if (story.summary || isAggregatorLink(story.url)) return story
      const { description } = await fetchArticle(story.url)
      return { ...story, summary: usefulSummary(story.title, description ?? '') }
    })
  )
}
