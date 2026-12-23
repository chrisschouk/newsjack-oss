import { describe, expect, it, vi } from 'vitest'
import type { ArticleText } from './article-text'
import { withArticleBlurbs } from './blurbs'

const page = (description?: string): ArticleText => ({ text: 'x', status: 'fetched', description })
const story = (url: string, summary = '') => ({
  url,
  title: 'SAULT release surprise album',
  summary,
})

describe('withArticleBlurbs', () => {
  it("uses the publisher's description when the feed sent no summary", async () => {
    const [result] = await withArticleBlurbs([story('https://stereogum.com/a')], async () =>
      page('The London group put out their twelfth record without warning.')
    )
    expect(result.summary).toBe('The London group put out their twelfth record without warning.')
  })

  it('does not fetch a story that has a summary, or a Google News link', async () => {
    const fetchArticle = vi.fn(async () => page('Comprehensive up-to-date news coverage'))
    const stories = [
      story('https://stereogum.com/a', 'Real text.'),
      story('https://news.google.com/rss/articles/1'),
    ]
    expect(await withArticleBlurbs(stories, fetchArticle)).toEqual(stories)
    expect(fetchArticle).not.toHaveBeenCalled()
  })

  it('stays empty when the page is blocked or its description is the headline', async () => {
    const blocked: ArticleText = { text: '', status: 'blocked' }
    const answers = [blocked, page('SAULT Release Surprise Album - Stereogum')]
    const stories = [story('https://a.com/1'), story('https://b.com/2')]
    const results = await withArticleBlurbs(stories, async () => answers.shift() ?? blocked)
    expect(results.map((result) => result.summary)).toEqual(['', ''])
  })
})
