import express from 'express'
import cors from 'cors'
import { ResearchServer } from './server.js'

export function createApi(server: ResearchServer) {
  const app = express()

  app.use(cors())
  app.use(express.json())

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', version: '1.0.0' })
  })

  app.post('/api/search', async (req, res) => {
    try {
      const result = await server.handleToolCall('research_search', req.body)
      res.json({ success: true, ...result })
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message })
    }
  })

  app.post('/api/scrape', async (req, res) => {
    try {
      const result = await server.handleToolCall('research_scrape', req.body)
      res.json({ success: true, ...result })
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message })
    }
  })

  app.post('/api/extract', async (req, res) => {
    try {
      const result = await server.handleToolCall('research_extract', req.body)
      res.json({ success: true, ...result })
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message })
    }
  })

  app.get('/api/usage', async (req, res) => {
    try {
      const result = await server.handleToolCall('research_usage', {})
      res.json({ success: true, ...result })
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message })
    }
  })

  app.get('/api/tools', async (_req, res) => {
    try {
      const result = await server.handleToolCall('research_list_tools', {})
      res.json({ success: true, tools: result })
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message })
    }
  })

  return app
}
