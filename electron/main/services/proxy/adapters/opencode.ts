import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'

export class OpenCodeAdapter extends BaseAdapter {
  readonly toolName = 'opencode'
  readonly routePrefix = '/tool/opencode'

  registerRoutes(app: any, handler: ProxyHandler): void {
    // OpenCode uses Responses API format
    app.post(`${this.routePrefix}/v1/responses`, async (req: Request, res: Response) => {
      await this.handleResponses(handler, req, res)
    })
    // Also support Chat Completions format as fallback
    app.post(`${this.routePrefix}/v1/chat/completions`, async (req: Request, res: Response) => {
      await this.handleChatCompletions(handler, req, res)
    })
  }

  private async handleResponses(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      const responsesRequest = req.body
      if (!responsesRequest || typeof responsesRequest !== 'object') {
        return res.status(400).json({ error: 'Missing or invalid request body' })
      }

      // Convert Responses API to Chat Completions format
      const chatRequest = this.convertResponsesToChatCompletions(responsesRequest, backend.defaultModel)
      this.prepareRequest(chatRequest, backend)

      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      console.log(`[OpenCodeAdapter] Converted request model: ${chatRequest.model}`)

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(chatRequest)
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`[OpenCodeAdapter] Backend error: ${response.status} ${errorText}`)
        return res.status(response.status).json({ error: errorText })
      }

      if (chatRequest.stream && response.body) {
        await this.handleStreamResponse(toolName, res, response.body, responsesRequest, backend, handler)
      } else {
        const chatData = await response.json()

        if (chatData.usage) {
          const projectId = handler.resolveProjectId(toolName)
          if (projectId) {
            handler.recordTokenUsage(
              projectId,
              toolName || 'unknown',
              chatData.usage.prompt_tokens || 0,
              chatData.usage.completion_tokens || 0
            )
          }
        }

        const responseData = this.convertChatCompletionsToResponses(chatData, responsesRequest)
        res.json(responseData)
      }
    } catch (error) {
      console.error('[OpenCodeAdapter] Error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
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

      if (requestData.stream) {
        requestData.stream_options = { include_usage: true }
      }

      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      const response = await fetch(targetUrl, {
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
            handler.recordTokenUsage(projectId, toolName || 'unknown', promptTokens, completionTokens)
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
      console.error('[OpenCodeAdapter] Chat completions error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }

  private convertResponsesToChatCompletions(responsesRequest: any, defaultModel: string): any {
    const messages: any[] = []

    // Convert input messages
    if (responsesRequest.input) {
      for (const msg of responsesRequest.input) {
        if (msg.role === 'developer') {
          messages.push({ role: 'system', content: this.extractContent(msg.content) })
        } else if (msg.role === 'user') {
          messages.push({ role: 'user', content: this.extractContent(msg.content) })
        } else if (msg.role === 'assistant') {
          messages.push({ role: 'assistant', content: this.extractContent(msg.content) })
        }
      }
    }

    const result: any = {
      model: defaultModel || responsesRequest.model,
      messages,
      stream: responsesRequest.stream || false
    }

    // Convert tools
    if (responsesRequest.tools && responsesRequest.tools.length > 0) {
      result.tools = responsesRequest.tools.map((tool: any) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description || '',
          parameters: tool.parameters || { type: 'object', properties: {} }
        }
      }))
    }

    if (responsesRequest.stream) {
      result.stream_options = { include_usage: true }
    }

    return result
  }

  private convertChatCompletionsToResponses(chatData: any, originalRequest: any): any {
    if (chatData.choices && chatData.choices.length > 0) {
      const choice = chatData.choices[0]
      const output: any[] = []

      if (choice.message.content) {
        output.push({
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text: choice.message.content }]
        })
      }

      if (choice.message.tool_calls) {
        for (const tc of choice.message.tool_calls) {
          output.push({
            type: 'function_call',
            id: tc.id,
            name: tc.function.name,
            arguments: tc.function.arguments
          })
        }
      }

      return {
        id: chatData.id || `resp_${Date.now()}`,
        object: 'response',
        created_at: Math.floor(Date.now() / 1000),
        model: chatData.model,
        output,
        usage: chatData.usage
      }
    }

    return chatData
  }

  private extractContent(content: any): string {
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      return content
        .filter((c: any) => c.type === 'text')
        .map((c: any) => c.text)
        .join('')
    }
    return ''
  }

  private async handleStreamResponse(
    toolName: string,
    res: Response,
    body: ReadableStream,
    originalRequest: any,
    backend: BackendConfig,
    handler: ProxyHandler
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')

    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let promptTokens = 0
    let completionTokens = 0
    let fullContent = ''
    const streamingToolCalls: Record<number, { id: string; name: string; arguments: string }> = {}

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed || trimmed === 'data: [DONE]') continue
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.slice(6))
              if (data.usage) {
                promptTokens = data.usage.prompt_tokens || promptTokens
                completionTokens = data.usage.completion_tokens || completionTokens
              }

              const delta = data.choices?.[0]?.delta

              // Convert text content to Responses API format
              if (delta?.content) {
                fullContent += delta.content
                res.write(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: delta.content })}\n\n`)
              }

              // Convert tool calls to Responses API format
              if (delta?.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const idx = tc.index ?? 0
                  if (tc.id && tc.function?.name) {
                    streamingToolCalls[idx] = { id: tc.id, name: tc.function.name, arguments: '' }
                  }
                  if (tc.function?.arguments && streamingToolCalls[idx]) {
                    streamingToolCalls[idx].arguments += tc.function.arguments
                  }
                }
              }
            } catch {
              // Ignore malformed chunks
            }
          }
        }
      }
    } finally {
      reader.releaseLock()
    }

    // Emit tool calls in Responses API format
    for (const idx of Object.keys(streamingToolCalls).map(Number)) {
      const tc = streamingToolCalls[idx]
      let args = {}
      try { args = JSON.parse(tc.arguments) } catch {}
      res.write(`data: ${JSON.stringify({ type: 'response.function_call', call_id: tc.id, name: tc.name, arguments: args })}\n\n`)
    }

    // Emit response.completed event with usage summary
    res.write(`data: ${JSON.stringify({
      type: 'response.completed',
      response: {
        usage: {
          input_tokens: promptTokens,
          output_tokens: completionTokens
        }
      }
    })}\n\n`)

    res.write('data: [DONE]\n\n')
    res.end()

    if (promptTokens > 0 || completionTokens > 0) {
      const projectId = handler.resolveProjectId(toolName)
      if (projectId) {
        handler.recordTokenUsage(projectId, toolName || 'unknown', promptTokens, completionTokens)
      }
    }
  }
}
