import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'
import { forwardAnthropicRequest } from '../anthropic-forward'

/**
 * Cline CLI adapter — supports both Anthropic Messages API and OpenAI Chat Completions.
 * Anthropic requests are forwarded directly to the configured Anthropic-compatible backend.
 */
export class ClineAdapter extends BaseAdapter {
  readonly toolName = 'cline'
  readonly routePrefix = '/tool/cline'

  registerRoutes(app: any, handler: ProxyHandler): void {
    // Anthropic Messages API format — direct forward, no conversion
    app.post(`${this.routePrefix}/v1/messages`, async (req: Request, res: Response) => {
      await this.handleAnthropic(handler, req, res)
    })
    // OpenAI Chat Completions format
    app.post(`${this.routePrefix}/v1/chat/completions`, async (req: Request, res: Response) => {
      await this.handleOpenAI(handler, req, res)
    })
  }

  private async handleAnthropic(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      if (!backend.anthropicBaseUrl) {
        return res.status(500).json({
          error: `Cline requires an Anthropic-compatible backend. Please configure the Anthropic URL for backend "${backend.name}".`
        })
      }

      const forwarded = await forwardAnthropicRequest(toolName, backend, req, res, handler)
      if (!forwarded) {
        return res.status(500).json({ error: 'Failed to forward Anthropic request' })
      }
    } catch (error) {
      console.error('[ClineAdapter] Anthropic error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }

  private async handleOpenAI(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      const requestData = { ...req.body }
      this.prepareRequest(requestData, backend)

      if (requestData.stream) {
        requestData.stream_options = { include_usage: true }
      }

      const headers = this.getHeaders(backend)
      const response = await fetch(this.getTargetUrl(backend), {
        method: 'POST',
        headers,
        body: JSON.stringify(requestData)
      })

      if (!response.ok) {
        const errorText = await response.text()
        return res.status(response.status).json({ error: errorText })
      }

      if (requestData.stream && response.body) {
        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('Connection', 'keep-alive')

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let promptTokens = 0
        let completionTokens = 0

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              const trimmed = line.trim()
              if (!trimmed || trimmed === 'data: [DONE]') {
                res.write(trimmed + '\n\n')
                continue
              }
              if (trimmed.startsWith('data: ')) {
                res.write(trimmed + '\n\n')
                try {
                  const data = JSON.parse(trimmed.slice(6))
                  if (data.usage) {
                    promptTokens = data.usage.prompt_tokens || promptTokens
                    completionTokens = data.usage.completion_tokens || completionTokens
                  }
                } catch { /* ignore */ }
              }
            }
          }
        } finally {
          reader.releaseLock()
        }

        res.end()

        if (promptTokens > 0 || completionTokens > 0) {
          const projectId = handler.resolveProjectId(toolName)
          if (projectId) {
            handler.recordTokenUsage(projectId, toolName, promptTokens, completionTokens)
          }
        }
      } else {
        const data = await response.json()

        if (data.usage) {
          const projectId = handler.resolveProjectId(toolName)
          if (projectId) {
            handler.recordTokenUsage(projectId, toolName, data.usage.prompt_tokens || 0, data.usage.completion_tokens || 0)
          }
        }

        res.json(data)
      }
    } catch (error) {
      console.error('[ClineAdapter] OpenAI error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }
}
