export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export interface SearchProvider {
  name: string
  search(query: string, count?: number): Promise<SearchResult[]>
}

export class SerpApiSearch implements SearchProvider {
  name = 'serpapi'
  private key: string

  constructor(key: string) {
    this.key = key
  }

  async search(query: string, count = 10): Promise<SearchResult[]> {
    if (!this.key) throw new Error('SERPAPI_KEY not configured')
    const params = new URLSearchParams({
      q: query,
      api_key: this.key,
      num: String(count),
      engine: 'google',
    })
    const res = await fetch(`https://serpapi.com/search?${params}`)
    if (!res.ok) throw new Error(`SerpAPI error: ${res.status}`)
    const data = await res.json() as any
    return (data.organic_results || []).map((r: any) => ({
      title: r.title || '',
      url: r.link || '',
      snippet: r.snippet || '',
    }))
  }
}

class GoogleSearch implements SearchProvider {
  name = 'google_cse'
  private key: string
  private cx: string

  constructor(key: string, cx: string) {
    this.key = key
    this.cx = cx
  }

  async search(query: string, count = 10): Promise<SearchResult[]> {
    if (!this.key || !this.cx) throw new Error('GOOGLE_API_KEY or GOOGLE_CX not configured')
    const params = new URLSearchParams({
      q: query,
      key: this.key,
      cx: this.cx,
      num: String(Math.min(count, 10)),
    })
    const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params}`)
    if (!res.ok) throw new Error(`Google CSE error: ${res.status}`)
    const data = await res.json() as any
    return (data.items || []).map((r: any) => ({
      title: r.title || '',
      url: r.link || '',
      snippet: r.snippet || '',
    }))
  }
}

class BingSearch implements SearchProvider {
  name = 'bing'
  private key: string

  constructor(key: string) {
    this.key = key
  }

  async search(query: string, count = 10): Promise<SearchResult[]> {
    if (!this.key) throw new Error('BING_API_KEY not configured')
    const res = await fetch(`https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=${count}`, {
      headers: { 'Ocp-Apim-Subscription-Key': this.key },
    })
    if (!res.ok) throw new Error(`Bing error: ${res.status}`)
    const data = await res.json() as any
    return (data.webPages?.value || []).map((r: any) => ({
      title: r.name || '',
      url: r.url || '',
      snippet: r.snippet || '',
    }))
  }
}

export function createSearchProviders(): SearchProvider[] {
  const providers: SearchProvider[] = []
  const serpKey = process.env.SERPAPI_KEY
  const googleKey = process.env.GOOGLE_API_KEY
  const googleCx = process.env.GOOGLE_CX
  const bingKey = process.env.BING_API_KEY

  if (serpKey) providers.push(new SerpApiSearch(serpKey))
  if (googleKey && googleCx) providers.push(new GoogleSearch(googleKey, googleCx))
  if (bingKey) providers.push(new BingSearch(bingKey))

  return providers
}
