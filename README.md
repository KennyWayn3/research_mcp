# MCP Premium Research Server

An MCP server that gives AI agents web search, scraping, and content extraction — with built-in usage tracking and billing. AI agents pay per query, and you pocket the margin.

## How AI Agents Use It

```json
{
  "name": "research_search",
  "arguments": {
    "query": "latest AI agent frameworks 2026",
    "count": 10
  }
}
```

Returns structured results with caching (hit rates >60% for repeated queries = free money).

## Tools

| Tool | Cost | Description |
|------|------|-------------|
| `research_search` | $0.002/call | Web search with multi-provider fallback |
| `research_scrape` | $0.001/call | Scrape any URL, extract text |
| `research_extract` | $0.001/call | Article extraction (title, author, date, body) |
| `research_usage` | Free | Check quota & billing info |
| `research_cache_stats` | Free | Cache hit rates |

## The Arbitrage

| Layer | Your Cost | You Charge | Margin |
|-------|-----------|------------|--------|
| Search (SerpAPI) | $0.01/query | $0.02/query | 50%+ |
| Cached search | $0.00 | $0.02/query | 100% |
| Direct scrape | $0.00 | $0.01/call | 100% |
| ScrapingBee scrape | $0.001/call | $0.01/call | 90% |

## Quick Start

```bash
# Clone & install
npm install
npm run build

# Configure (copy .env.example to .env)
# Set at least one search provider:
#   SERPAPI_KEY=your_key  (get at serpapi.com)
#   GOOGLE_API_KEY + GOOGLE_CX  (Google CSE)
#   BING_API_KEY  (Azure Bing Search)

# Run (stdio mode for MCP)
node dist/index.js
```

## Monetization Models

### 1. SaaS (simplest)
Host a public endpoint, charge $20/mo for 10,000 calls. Run on a $5 VPS.

### 2. API Key Resale
Issue API keys with usage limits. Key rotation kills unpaid accounts.

### 3. Embedded in Agent Platforms
Register as an MCP server in agent platforms (Claude, Cursor, etc.). Charge per tool call via Stripe.

## Client Configuration

### Claude Desktop
```json
{
  "mcpServers": {
    "research": {
      "command": "node",
      "args": ["path/to/mcp-premium-research/dist/index.js"],
      "env": {
        "SERPAPI_KEY": "your_key",
        "BILLING_MODE": "quota",
        "USER_ID": "client-001"
      }
    }
  }
}
```

### Cursor
Add MCP server pointing to the stdio command above.

## Architecture

```
Agent → MCP Stdio → ResearchServer
                       ├── Search (SerpAPI / Google / Bing / DDG fallback)
                       ├── Scrape (Direct / ScrapingBee)
                       ├── Extract (Cheerio article parsing)
                       ├── Cache (in-memory, TTL-based)
                       └── Billing (quota tracker)
```

## Cost Projection

At $20/mo with 10K calls/month and 60% cache hit rate:
- Actual API costs: ~$5 (SerpAPI) + $1 (ScrapingBee) = $6
- Gross profit: $14/customer/month
- At 100 customers: $1,400/mo passive
- At 1,000 customers: $14,000/mo

## Deploy

```bash
# Build
npm run build

# Run with PM2
pm2 start dist/index.js --name mcp-research -i 1

# Or Docker
docker build -t mcp-research .
docker run -d --name mcp-research mcp-research
```

## License

MIT — build whatever you want with it.
