import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'

export abstract class OpenAICompatibleAdapter extends BaseAdapter {
  abstract readonly toolName: string
  abstract readonly routePrefix: string

  registerRoutes(app: any, handler: ProxyHandler): void {
    app.post(`${this.routePrefix}/v1/chat/completions`, async (req: Request, res: Response) => {
      await this.handleChatCompletions(handler, req, res)
    })
  }

  private async handleChatCompletions(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      const requestData = { ...req.body }
      this.prepareRequest(requestData, backend)

      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestData)
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`[${this.toolName}] Backend error: ${response.status} ${errorText}`)
        return res.status(response.status).json({ error: errorText })
      }

      if (requestData.stream && response.body) {
        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('Connection', 'keep-alive')

        let outputTokens = 0
        let promptTokens = 0
        let hasFinishReason = false
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let lastChunk: any = null

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                res.write(line + '\n\n')
                const jsonStr = line.slice(6).trim()
                if (jsonStr === '[DONE]') continue
                try {
                  const chunk = JSON.parse(jsonStr)
                  lastChunk = chunk
                  if (chunk.choices?.[0]?.finish_reason) {
                    hasFinishReason = true
                  }
                  if (chunk.usage) {
                    outputTokens = chunk.usage.completion_tokens || outputTokens
                    promptTokens = chunk.usage.prompt_tokens || promptTokens
                  }
                } catch { /* ignore parse errors in stream chunks */ }
              }
            }
          }
        } finally {
          reader.releaseLock()
        }

        // Ensure finish_reason is sent before [DONE]
        if (!hasFinishReason) {
          const finishChunk = {
            id: lastChunk?.id || `chatcmpl_${Date.now()}`,
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: lastChunk?.model || requestData.model,
            choices: [{
              index: 0,
              delta: {},
              finish_reason: 'stop'
            }]
          }
          res.write(`data: ${JSON.stringify(finishChunk)}\n\n`)
        }

        res.write('data: [DONE]\n\n')
        res.end()

        console.log(`[${this.toolName}] Stream finished: outputTokens=${outputTokens}, promptTokens=${promptTokens}, hadFinishReason=${hasFinishReason}`)

        if (outputTokens > 0 || promptTokens > 0) {
          const projectId = handler.resolveProjectId(toolName)
          if (projectId) {
            handler.recordTokenUsage(projectId, toolName || 'unknown', promptTokens, outputTokens)
          }
        }
      } else {
        const data = await response.json()

        if (data.usage) {
          const projectId = handler.resolveProjectId(toolName)
          if (projectId) {
            handler.recordTokenUsage(
              projectId,
              toolName || 'unknown',
              data.usage.prompt_tokens || 0,
              data.usage.completion_tokens || 0
            )
          }
        }

        res.json(data)
      }
    } catch (error) {
      console.error(`${this.toolName} proxy error:`, error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }
}
