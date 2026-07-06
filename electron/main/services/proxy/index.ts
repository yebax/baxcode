import express, { Request, Response, NextFunction } from 'express'
import { createServer, Server } from 'http'
import { backendService } from '../backend'
import { statsService } from '../stats'
import { terminalService } from '../terminal'
import { ProxyHandler } from './types'
import { registerAllRoutes } from './registry'

// Register all adapters
import { CodexAdapter } from './adapters/codex'
import { GeminiAdapter } from './adapters/gemini'
import { ClaudeAdapter } from './adapters/claude'
import { QwenAdapter } from './adapters/qwen'
import { KimiAdapter } from './adapters/kimi'
import { HermesAdapter } from './adapters/hermes'
import { CodeBuddyAdapter } from './adapters/codebuddy'
import { OpenCodeAdapter } from './adapters/opencode'
import { AoeCodeAdapter } from './adapters/aoe'
import { ClineAdapter } from './adapters/cline'
import { MimoCodeAdapter } from './adapters/mimo'
import { registerAdapter } from './registry'

// Register adapters
registerAdapter(new CodexAdapter())
registerAdapter(new GeminiAdapter())
registerAdapter(new ClaudeAdapter())
registerAdapter(new QwenAdapter())
registerAdapter(new KimiAdapter())
registerAdapter(new HermesAdapter())
registerAdapter(new CodeBuddyAdapter())
registerAdapter(new OpenCodeAdapter())
registerAdapter(new AoeCodeAdapter())
registerAdapter(new ClineAdapter())
registerAdapter(new MimoCodeAdapter())

interface ProxyConfig {
  port: number
  host: string
}

class EmbeddedProxy {
  private app: express.Application
  private server: Server | null = null
  private config: ProxyConfig

  constructor() {
    this.app = express()
    this.config = {
      port: 0,
      host: '127.0.0.1'
    }
    this.setupMiddleware()
    this.setupRoutes()
  }

  private setupMiddleware(): void {
    this.app.use(express.json({ limit: '50mb' }))
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      console.log(`[Proxy] ${req.method} ${req.path}`)
      if (req.method === 'POST' && req.body) {
        console.log('[Proxy] Request body preview:', JSON.stringify(req.body).slice(0, 300))
      }
      next()
    })
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      res.header('Access-Control-Allow-Origin', '*')
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      if (req.method === 'OPTIONS') {
        res.sendStatus(200)
      } else {
        next()
      }
    })
  }

  private resolveProjectId(toolName: string | undefined): string | null {
    if (toolName) {
      const id = terminalService.getProjectIdByTool(toolName)
      if (id) return id
    }
    return terminalService.getActiveProjectId()
  }

  private setupRoutes(): void {
    const handler: ProxyHandler = {
      getBackend: (toolName?: string) => {
        if (toolName) {
          const toolBackend = backendService.getToolActive(toolName)
          if (toolBackend) {
            console.log(`[Proxy] Using tool-specific backend for ${toolName}: ${toolBackend.name}`)
            return toolBackend
          }
        }
        const globalBackend = backendService.getActive()
        if (globalBackend) {
          console.log(`[Proxy] Using global active backend: ${globalBackend.name}`)
        }
        return globalBackend
      },
      resolveProjectId: (toolName?: string) => this.resolveProjectId(toolName),
      recordTokenUsage: (projectId: string, toolName: string, promptTokens: number, outputTokens: number) => {
        statsService.recordTokenUsage(projectId, toolName, promptTokens, outputTokens)
      }
    }

    // Register adapter routes
    registerAllRoutes(this.app, handler)

    // Legacy routes (backward compatibility)
    this.app.post('/v1/chat/completions', async (req: Request, res: Response) => {
      const backend = handler.getBackend()
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }
      // Forward to qwen-code adapter as default OpenAI handler
      req.url = '/tool/qwen-code/v1/chat/completions'
      this.app.handle(req, res)
    })

    this.app.post('/v1/messages', async (req: Request, res: Response) => {
      const backend = handler.getBackend()
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }
      req.url = '/tool/claude-code/v1/messages'
      this.app.handle(req, res)
    })

    this.app.get('/v1/models', async (req: Request, res: Response) => {
      const backend = handler.getBackend()
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }
      try {
        const headers: Record<string, string> = {}
        if (backend.apiKey) {
          headers['Authorization'] = `Bearer ${backend.apiKey}`
        }
        const response = await fetch(`${backend.openaiBaseUrl}/models`, { headers })
        const data = await response.json()
        res.json(data)
      } catch (error) {
        console.error('Models error:', error)
        res.status(500).json({ error: (error as Error).message })
      }
    })

    this.app.post('/v1/responses', async (req: Request, res: Response) => {
      const backend = handler.getBackend()
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }
      req.url = '/tool/codex/v1/responses'
      this.app.handle(req, res)
    })

    // Backend management endpoints
    this.app.get('/api/backends', (req: Request, res: Response) => {
      const backends = backendService.getAll()
      res.json(backends.map((b) => ({ ...b, apiKey: '***' })))
    })
  }

  async start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = createServer(this.app)

      this.server.listen(0, this.config.host, () => {
        const address = this.server!.address()
        if (address && typeof address === 'object') {
          this.config.port = address.port
          console.log(`Embedded proxy started on http://${this.config.host}:${this.config.port}`)
          resolve(this.config.port)
        } else {
          reject(new Error('Failed to get server address'))
        }
      })

      this.server.on('error', (error) => {
        reject(error)
      })
    })
  }

  stop(): void {
    if (this.server) {
      this.server.close()
      this.server = null
    }
  }

  getPort(): number {
    return this.config.port
  }

  getUrl(): string {
    return `http://${this.config.host}:${this.config.port}`
  }
}

export const embeddedProxy = new EmbeddedProxy()
