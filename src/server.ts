import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'
import { UsageTracker } from './billing/tracker.js'
import { createSearchProviders, type SearchProvider } from './providers/search.js'
import { createScrapeProviders, type ScrapeProvider } from './providers/scrape.js'
import { SearchSchema, executeSearch } from './tools/search.js'
import { ScrapeSchema, executeScrape } from './tools/scrape.js'
import { ExtractSchema, executeExtract } from './tools/extract.js'
import { searchCache, scrapeCache } from './cache.js'

export class ResearchServer {
  private server: Server
  private tracker: UsageTracker
  private searchProviders: SearchProvider[]
  private scrapeProviders: ScrapeProvider[]
  private userId: string

  constructor(userId = 'anon') {
    this.userId = userId
    this.tracker = new UsageTracker()
    this.searchProviders = createSearchProviders()
    this.scrapeProviders = createScrapeProviders()

    this.server = new Server(
      { name: 'mcp-premium-research', version: '1.0.0' },
      { capabilities: { tools: {} } },
    )

    this.setupHandlers()
  }

  private setupHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'research_search',
          description: `Search the web for information. Returns cached results when available. Cost: $0.002/search`,
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Search query (1-500 chars)' },
              count: { type: 'number', default: 10, description: 'Number of results (1-20)' },
              freshness: { type: 'string', enum: ['any', 'day', 'week', 'month'], default: 'any', description: 'How recent results should be' },
            },
            required: ['query'],
          },
        },
        {
          name: 'research_scrape',
          description: `Scrape a webpage and extract clean text. Cost: $0.001/page`,
          inputSchema: {
            type: 'object',
            properties: {
              url: { type: 'string', description: 'URL to scrape' },
              extract_links: { type: 'boolean', default: false, description: 'Extract all links' },
              extract_images: { type: 'boolean', default: false, description: 'Extract image URLs' },
              max_length: { type: 'number', default: 25000, description: 'Max text length' },
            },
            required: ['url'],
          },
        },
        {
          name: 'research_extract',
          description: `Extract clean article content from a URL. Returns title, author, date, body text. Cost: $0.001/article`,
          inputSchema: {
            type: 'object',
            properties: {
              url: { type: 'string', description: 'URL to extract article from' },
              include_html: { type: 'boolean', default: false, description: 'Include simplified HTML' },
            },
            required: ['url'],
          },
        },
        {
          name: 'research_usage',
          description: 'Check your current usage statistics and quota remaining',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'research_cache_stats',
          description: 'Get cache hit rate statistics (admin)',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
      ],
    }))

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params

      if (name === 'research_usage') {
        const usage = this.tracker.getUsage(this.userId)
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              tier: usage?.tier || 'free',
              dailyUsed: usage?.dailyUsed || 0,
              dailyLimit: this.tracker.getConfig().freeDailyLimit,
              totalSpent: usage?.totalSpent || 0,
              remaining: (this.tracker.getConfig().freeDailyLimit - (usage?.dailyUsed || 0)),
              upgradeUrl: 'https://mcp-research.pro/pricing',
            }, null, 2),
          }],
        }
      }

      if (name === 'research_cache_stats') {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              search: searchCache.getStats(),
              scrape: scrapeCache.getStats(),
            }, null, 2),
          }],
        }
      }

      // Check quota for billable tools
      const quota = this.tracker.checkQuota(this.userId)
      if (!quota.allowed) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Quota exceeded: ${quota.reason}` }],
        }
      }

      try {
        let result: any

        switch (name) {
          case 'research_search': {
            const parsed = SearchSchema.parse(args)
            result = await executeSearch(parsed, this.searchProviders)
            this.tracker.recordUsage(this.userId, 'research_search')
            break
          }

          case 'research_scrape': {
            const parsed = ScrapeSchema.parse(args)
            result = await executeScrape(parsed, this.scrapeProviders)
            this.tracker.recordUsage(this.userId, 'research_scrape')
            break
          }

          case 'research_extract': {
            const parsed = ExtractSchema.parse(args)
            result = await executeExtract(parsed, this.scrapeProviders)
            this.tracker.recordUsage(this.userId, 'research_extract')
            break
          }

          default:
            throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`)
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2),
          }],
        }
      } catch (err) {
        if (err instanceof McpError) throw err
        return {
          isError: true,
          content: [{ type: 'text', text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        }
      }
    })
  }

  async handleToolCall(name: string, args: Record<string, unknown>): Promise<any> {
    if (name === 'research_usage') {
      const usage = this.tracker.getUsage(this.userId)
      return {
        tier: usage?.tier || 'free',
        dailyUsed: usage?.dailyUsed || 0,
        dailyLimit: this.tracker.getConfig().freeDailyLimit,
        totalSpent: usage?.totalSpent || 0,
        remaining: (this.tracker.getConfig().freeDailyLimit - (usage?.dailyUsed || 0)),
        upgradeUrl: 'https://mcp-research.pro/pricing',
      }
    }

    if (name === 'research_cache_stats') {
      return {
        search: searchCache.getStats(),
        scrape: scrapeCache.getStats(),
      }
    }

    if (name === 'research_list_tools') {
      return [
        { name: 'research_search', description: 'Web search. Params: query (string, required), count (number, default 10), freshness (any|day|week|month)' },
        { name: 'research_scrape', description: 'Scrape URL. Params: url (string, required), extract_links (boolean), extract_images (boolean), max_length (number)' },
        { name: 'research_extract', description: 'Extract article. Params: url (string, required), include_html (boolean)' },
        { name: 'research_usage', description: 'Check usage/quota' },
      ]
    }

    // Check quota for billable tools
    const quota = this.tracker.checkQuota(this.userId)
    if (!quota.allowed) {
      return { error: `Quota exceeded: ${quota.reason}` }
    }

    switch (name) {
      case 'research_search': {
        const parsed = SearchSchema.parse(args)
        const result = await executeSearch(parsed, this.searchProviders)
        this.tracker.recordUsage(this.userId, 'research_search')
        return { result, cached: result.cached, provider: result.provider }
      }

      case 'research_scrape': {
        const parsed = ScrapeSchema.parse(args)
        const result = await executeScrape(parsed, this.scrapeProviders)
        this.tracker.recordUsage(this.userId, 'research_scrape')
        return result
      }

      case 'research_extract': {
        const parsed = ExtractSchema.parse(args)
        const result = await executeExtract(parsed, this.scrapeProviders)
        this.tracker.recordUsage(this.userId, 'research_extract')
        return result
      }

      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport()
    await this.server.connect(transport)
    console.error(`MCP Premium Research Server v1.0.0 running`)
    console.error(`Search providers: ${this.searchProviders.map(p => p.name).join(', ') || 'none (using web fallback)'}`)
    console.error(`Scrape providers: ${this.scrapeProviders.map(p => p.name).join(', ')}`)
    console.error(`Billing mode: ${this.tracker.getConfig().mode}`)
  }
}
