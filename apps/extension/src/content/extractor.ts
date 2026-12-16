import type { ExtractedArticle } from '../lib/types'

/**
 * Self-contained article extractor designed to be passed to
 * chrome.scripting.executeScript({ func: extractAndDetect }).
 *
 * Function.prototype.toString() serialises this for cross-context
 * execution, so every helper must live inside the outer function.
 * No imports, no external references except `window`/`document`.
 */
export function extractAndDetect(): { article: ExtractedArticle | null; isArticle: boolean } {
  function extractSource(): string {
    try {
      const hostname = new URL(window.location.href).hostname
      const domain = hostname.replace(/^www\./, '')
      const parts = domain.split('.')
      if (parts.length >= 2) {
        return parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
      }
      return domain
    } catch {
      return 'Unknown Source'
    }
  }

  type ExtractedData = {
    title?: string
    description?: string
    date?: string
    image?: string
  }

  type JsonLdSchema = {
    '@type'?: string
    headline?: string
    name?: string
    description?: string
    articleBody?: string
    datePublished?: string
    dateCreated?: string
    image?: string | { url?: string }
  }

  function extractOpenGraph(): ExtractedData {
    const getMetaContent = (property: string): string | undefined => {
      const meta = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`)
      return meta?.getAttribute('content') || undefined
    }

    return {
      title: getMetaContent('og:title') || getMetaContent('twitter:title'),
      description:
        getMetaContent('og:description') ||
        getMetaContent('twitter:description') ||
        getMetaContent('description'),
      date: getMetaContent('article:published_time') || getMetaContent('og:article:published_time'),
      image: getMetaContent('og:image') || getMetaContent('twitter:image'),
    }
  }

  function extractJsonLd(): ExtractedData {
    function schemasFrom(data: unknown): JsonLdSchema[] {
      const candidates: unknown[] = Array.isArray(data) ? data : [data]
      return candidates.filter(
        (schema): schema is JsonLdSchema => !!schema && typeof schema === 'object'
      )
    }

    function isArticleSchema(schema: JsonLdSchema): boolean {
      return ['Article', 'NewsArticle', 'BlogPosting', 'WebPage'].includes(schema['@type'] || '')
    }

    function dataFrom(schema: JsonLdSchema): ExtractedData {
      return {
        title: schema.headline || schema.name,
        description: schema.description || schema.articleBody?.slice(0, 200),
        date: schema.datePublished || schema.dateCreated,
        image: typeof schema.image === 'string' ? schema.image : schema.image?.url,
      }
    }

    const scripts = document.querySelectorAll('script[type="application/ld+json"]')
    for (const script of scripts) {
      try {
        const schema = schemasFrom(JSON.parse(script.textContent || '')).find(isArticleSchema)
        if (schema) return dataFrom(schema)
      } catch {
        // skip invalid JSON
      }
    }
    return {}
  }

  function extractFromDom(): ExtractedData {
    function mainContent(): Element | null {
      return (
        document.querySelector('article') ||
        document.querySelector('[role="main"]') ||
        document.querySelector('main')
      )
    }

    function firstParagraph(article: Element | null): string {
      return article?.querySelector('p')?.textContent?.trim().slice(0, 300) || ''
    }

    function heroImage(article: Element | null): string | undefined {
      const image =
        article?.querySelector('img') ||
        document.querySelector('[class*="hero"] img, [class*="featured"] img')
      return image?.getAttribute('src') || undefined
    }

    const article = mainContent()

    return {
      title: document.querySelector('h1')?.textContent?.trim() || document.title,
      description: firstParagraph(article),
      image: heroImage(article),
    }
  }

  function extractDateFromPage(): string | undefined {
    const timeEl = document.querySelector('time[datetime]')
    if (timeEl) {
      return timeEl.getAttribute('datetime') || undefined
    }
    const dateMeta = document.querySelector(
      'meta[name="date"], meta[name="DC.date"], meta[name="article:published_time"]'
    )
    if (dateMeta) {
      return dateMeta.getAttribute('content') || undefined
    }
    return undefined
  }

  function detectIsArticle(): boolean {
    const url = window.location.href
    const patterns = [
      /\/article\//,
      /\/news\//,
      /\/story\//,
      /\/post\//,
      /\/blog\//,
      /\/\d{4}\/\d{2}\//,
    ]
    if (patterns.some((p) => p.test(url))) return true
    if (document.querySelector('article')) return true
    const scripts = document.querySelectorAll('script[type="application/ld+json"]')
    for (const script of scripts) {
      try {
        const data = JSON.parse(script.textContent || '')
        const schemas = Array.isArray(data) ? data : [data]
        if (schemas.some((s) => ['Article', 'NewsArticle', 'BlogPosting'].includes(s['@type']))) {
          return true
        }
      } catch {
        // skip
      }
    }
    return false
  }

  function extract(): ExtractedArticle | null {
    const url = window.location.href
    const source = extractSource()

    const og = extractOpenGraph()
    if (og.title && og.description) {
      return {
        title: og.title,
        description: og.description,
        url,
        source,
        date: og.date || extractDateFromPage(),
        image: og.image,
      }
    }

    const jsonLd = extractJsonLd()
    if (jsonLd.title && jsonLd.description) {
      return {
        title: jsonLd.title,
        description: jsonLd.description,
        url,
        source,
        date: jsonLd.date || extractDateFromPage(),
        image: jsonLd.image,
      }
    }

    const dom = extractFromDom()
    if (dom.title) {
      return {
        title: dom.title,
        description: dom.description || '',
        url,
        source,
        date: extractDateFromPage(),
        image: dom.image,
      }
    }

    return null
  }

  return { article: extract(), isArticle: detectIsArticle() }
}
