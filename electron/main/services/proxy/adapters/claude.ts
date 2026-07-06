import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'
import { forwardAnthropicRequest } from '../anthropic-forward'

export class ClaudeAdapter extends BaseAdapter {
  readonly toolName = 'claude-code'
  readonly routePrefix = '/tool/claude-code'

  registerRoutes(app: any, handler: ProxyHandler): void {
    app.post(`${this.routePrefix}/v1/messages`, async (req: Request, res: Response) => {
      await this.handleMessages(handler, req, res)
    })
  }

  private async handleMessages(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      if (!backend.anthropicBaseUrl) {
        return res.status(500).json({
          error: `Claude Code requires an Anthropic-compatible backend. Please configure the Anthropic URL for backend "${backend.name}".`
        })
      }

      const forwarded = await forwardAnthropicRequest(toolName, backend, req, res, handler)
      if (!forwarded) {
        return res.status(500).json({ error: 'Failed to forward Anthropic request' })
      }
    } catch (error) {
      console.error('Claude proxy error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }
}
