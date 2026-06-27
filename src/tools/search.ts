import { z } from 'zod'
import type { SearchProvider } from '../providers/search.js'
import { searchCache } from '../cache.js'

export const SearchSchema = z.object({
  query: z.string().min(1).max(500).describe('Search query'),
  count: z.number().min(1).max(20).default(10).describe('Number of results (1-20)'),
  freshness: z.enum(['any', 'day', 'week', 'month']).default('any').describe('Freshness preference'),
})

export type SearchArgs = z.infer<typeof SearchSchema>

export async function executeSearch(
  args: SearchArgs,
  providers: SearchProvider[],
): Promise<{ results: Array<{ title: string; url: string; snippet: string }>; provider: string; cached: boolean }> {
  const cacheKey = `search:${args.query}:${args.count}:${args.freshness}`
  const cached = searchCache.get<{ results: any[]; provider: string }>(cacheKey)
  if (cached) {
    return { ...cached, cached: true }
  }

  if (providers.length === 0) {
    // Fallback: use a basic web fetch approach
    const results = await basicWebSearch(args.query, args.count)
    const result = { results, provider: 'web_fallback' }
    searchCache.set(cacheKey, result, 300000)
    return { ...result, cached: false }
  }

  const errors: string[] = []
  for (const provider of providers) {
    try {
      const results = await provider.search(args.query, args.count)
      const result = { results, provider: provider.name }
      searchCache.set(cacheKey, result, 300000)
      return { ...result, cached: false }
    } catch (err) {
      errors.push(`${provider.name}: ${err}`)
    }
  }

  throw new Error(`All search providers failed: ${errors.join('; ')}`)
}

async function basicWebSearch(query: string, count: number): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  })
  const html = await res.text()
  const results: Array<{ title: string; url: string; snippet: string }> = []

  const titleRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi
  const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi

  let match: RegExpExecArray | null
  const titles: string[] = []
  const urls: string[] = []
  const snippets: string[] = []

  while ((match = titleRegex.exec(html)) !== null && titles.length < count) {
    urls.push(match[1].replace(/\/\/duckduckgo\.com\/l\/\?uddg=/, '').replace(/&rut=.*$/, ''))
    titles.push(match[2].replace(/<[^>]*>/g, '').trim())
  }

  while ((match = snippetRegex.exec(html)) !== null && snippets.length < count) {
    snippets.push(match[1].replace(/<[^>]*>/g, '').trim())
  }

  for (let i = 0; i < Math.min(count, titles.length); i++) {
    results.push({
      title: titles[i] || '',
      url: urls[i] ? decodeURIComponent(urls[i]) : '',
      snippet: snippets[i] || '',
    })
  }

  return results
}
