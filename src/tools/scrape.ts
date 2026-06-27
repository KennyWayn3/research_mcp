import { z } from 'zod'
import * as cheerio from 'cheerio'
import type { ScrapeProvider } from '../providers/scrape.js'
import { scrapeCache } from '../cache.js'

export const ScrapeSchema = z.object({
  url: z.string().url().describe('URL to scrape'),
  extract_links: z.boolean().default(false).describe('Extract all links from page'),
  extract_images: z.boolean().default(false).describe('Extract image URLs'),
  max_length: z.number().min(100).max(100000).default(25000).describe('Max content length'),
})

export type ScrapeArgs = z.infer<typeof ScrapeSchema>

interface ScrapeToolResult {
  url: string
  title: string
  text: string
  links?: string[]
  images?: string[]
  statusCode: number
  cached: boolean
}

export async function executeScrape(args: ScrapeArgs, providers: ScrapeProvider[]): Promise<ScrapeToolResult> {
  const cacheKey = `scrape:${args.url}:${args.extract_links}:${args.extract_images}`
  const cached = scrapeCache.get<Omit<ScrapeToolResult, 'cached'>>(cacheKey)
  if (cached) {
    return { ...cached, cached: true }
  }

  const errors: string[] = []
  for (const provider of providers) {
    try {
      const result = await provider.scrape(args.url)
      const $ = cheerio.load(result.content)

      const title = $('title').first().text().trim() || $('h1').first().text().trim() || ''
      $('script, style, nav, footer, header, noscript, iframe').remove()
      const text = $('body').text().replace(/\s+/g, ' ').trim().slice(0, args.max_length)

      const response: Omit<ScrapeToolResult, 'cached'> = {
        url: result.url,
        title,
        text,
        statusCode: result.statusCode,
      }

      if (args.extract_links) {
        response.links = []
        $('a[href]').each((_, el) => {
          const href = $(el).attr('href')
          if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
            try {
              response.links!.push(new URL(href, result.url).href)
            } catch { /* skip invalid */ }
          }
        })
      }

      if (args.extract_images) {
        response.images = []
        $('img[src]').each((_, el) => {
          const src = $(el).attr('src')
          if (src) {
            try {
              response.images!.push(new URL(src, result.url).href)
            } catch { /* skip invalid */ }
          }
        })
      }

      scrapeCache.set(cacheKey, response, 600000)
      return { ...response, cached: false }
    } catch (err) {
      errors.push(`${provider.name}: ${err}`)
    }
  }

  throw new Error(`All scrape providers failed: ${errors.join('; ')}`)
}
