import { z } from 'zod'
import * as cheerio from 'cheerio'
import type { ScrapeProvider } from '../providers/scrape.js'
import { scrapeCache } from '../cache.js'

export const ExtractSchema = z.object({
  url: z.string().url().describe('URL to extract content from'),
  include_html: z.boolean().default(false).describe('Include simplified HTML alongside markdown'),
})

export type ExtractArgs = z.infer<typeof ExtractSchema>

interface ExtractResult {
  url: string
  title: string
  content: string
  excerpt: string
  author: string | null
  date: string | null
  siteName: string | null
  wordCount: number
  html?: string
  cached: boolean
}

export async function executeExtract(args: ExtractArgs, providers: ScrapeProvider[]): Promise<ExtractResult> {
  const cacheKey = `extract:${args.url}:${args.include_html}`
  const cached = scrapeCache.get<Omit<ExtractResult, 'cached'>>(cacheKey)
  if (cached) {
    return { ...cached, cached: true }
  }

  const errors: string[] = []
  for (const provider of providers) {
    try {
      const result = await provider.scrape(args.url)
      const $ = cheerio.load(result.content)

      const title = $('title').first().text().trim() ||
        $('meta[property="og:title"]').attr('content')?.trim() || ''
      const author = $('meta[name="author"]').attr('content')?.trim() ||
        $('meta[property="article:author"]').attr('content')?.trim() || null
      const date = $('meta[property="article:published_time"]').attr('content')?.trim() ||
        $('meta[name="date"]').attr('content')?.trim() || null
      const siteName = $('meta[property="og:site_name"]').attr('content')?.trim() ||
        $('meta[name="application-name"]').attr('content')?.trim() || null

      $('script, style, nav, footer, header, noscript, iframe, .sidebar, .comments, .nav, .menu, .header, .footer').remove()

      const articleSelectors = ['article', '[role="main"]', 'main', '.post-content', '.entry-content', '.article-content', '.content', '#content']
      let contentEl = null
      for (const sel of articleSelectors) {
        const el = $(sel).first()
        if (el.length) { contentEl = el; break }
      }

      const contentSource = contentEl || $('body')
      const content = contentSource.text().replace(/\s+/g, ' ').trim()
      const excerpt = content.slice(0, 300)
      const wordCount = content.split(/\s+/).length

      const response: Omit<ExtractResult, 'cached'> = {
        url: result.url,
        title,
        content,
        excerpt,
        author,
        date,
        siteName,
        wordCount,
      }

      if (args.include_html) {
        response.html = contentSource.html() || ''
      }

      scrapeCache.set(cacheKey, response, 600000)
      return { ...response, cached: false }
    } catch (err) {
      errors.push(`${provider.name}: ${err}`)
    }
  }

  throw new Error(`All scrape providers failed: ${errors.join('; ')}`)
}
