import 'dotenv/config'
import { ResearchServer } from './server.js'
import { createApi } from './api.js'

const server = new ResearchServer(process.env.USER_ID || 'anon')
const PORT = Number(process.env.PORT) || 3100

// If HTTP_PORT is set, run in HTTP mode; otherwise run in MCP stdio mode
if (process.env.HTTP_PORT || process.env.PORT) {
  const app = createApi(server)
  app.listen(PORT, () => {
    console.error(`MCP Premium Research API running on http://0.0.0.0:${PORT}`)
    console.error(`Search providers: ${['web_fallback (DuckDuckGo)'].join(', ')}`)
    console.error(`Billing mode: ${'free (50 calls/day)'}`)
    console.error(`Endpoints:`)
    console.error(`  POST /api/search   - Web search`)
    console.error(`  POST /api/scrape   - Scrape URL`)
    console.error(`  POST /api/extract  - Extract article`)
    console.error(`  GET  /api/usage    - Check quota`)
    console.error(`  GET  /api/tools    - List tools`)
    console.error(`  GET  /health       - Health check`)
  })
} else {
  server.run().catch((err) => {
    console.error('Fatal error:', err)
    process.exit(1)
  })
}
