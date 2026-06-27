export interface ScrapeResult {
  url: string
  content: string
  contentType: string
  statusCode: number
}

export interface ScrapeProvider {
  name: string
  scrape(url: string): Promise<ScrapeResult>
}

export class DirectScrape implements ScrapeProvider {
  name = 'direct'

  async scrape(url: string): Promise<ScrapeResult> {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    })
    return {
      url: res.url,
      content: await res.text(),
      contentType: res.headers.get('content-type') || 'text/html',
      statusCode: res.status,
    }
  }
}

export class ScrapingBeeScrape implements ScrapeProvider {
  name = 'scrapingbee'
  private key: string

  constructor(key: string) {
    this.key = key
  }

  async scrape(url: string): Promise<ScrapeResult> {
    if (!this.key) throw new Error('SCRAPINGBEE_KEY not configured')
    const params = new URLSearchParams({
      api_key: this.key,
      url,
      render_js: 'false',
      premium: 'true',
    })
    const res = await fetch(`https://app.scrapingbee.com/api/v1?${params}`, {
      signal: AbortSignal.timeout(30000),
    })
    return {
      url,
      content: await res.text(),
      contentType: res.headers.get('content-type') || 'text/html',
      statusCode: res.status,
    }
  }
}

export function createScrapeProviders(): ScrapeProvider[] {
  const providers: ScrapeProvider[] = [new DirectScrape()]
  const beeKey = process.env.SCRAPINGBEE_KEY
  if (beeKey) providers.push(new ScrapingBeeScrape(beeKey))
  return providers
}
