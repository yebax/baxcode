import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'
import { cleanToolCallTags, validateToolMessages } from '../utils'

export class GeminiAdapter extends BaseAdapter {
  readonly toolName = 'gemini-cli'
  readonly routePrefix = '/tool/gemini-cli'

  registerRoutes(app: any, handler: ProxyHandler): void {
    app.get(`${this.routePrefix}/v1beta/models`, async (req: Request, res: Response) => {
      await this.handleModels(handler, req, res)
    })
    app.post(`${this.routePrefix}/v1beta/models/:model(*)`, async (req: Request, res: Response) => {
      const modelParam = req.params.model
      if (modelParam.endsWith(':generateContent')) {
        await this.handleGenerateContent(handler, req, res, false)
      } else if (modelParam.endsWith(':streamGenerateContent')) {
        await this.handleGenerateContent(handler, req, res, true)
      } else {
        res.status(404).json({ error: `Unknown Gemini action: ${modelParam}` })
      }
    })
  }

  private async handleModels(handler: ProxyHandler, _req: Request, res: Response): Promise<void> {
    try {
      const backend = handler.getBackend(this.toolName)
      if (!backend) {
        res.status(500).json({ error: 'No active backend configured' })
        return
      }
      res.json({
        models: [
          {
            name: `models/${backend.defaultModel}`,
            displayName: backend.defaultModel,
            supportedGenerationMethods: ['generateContent', 'streamGenerateContent']
          }
        ]
      })
    } catch (error) {
      console.error('Gemini models error:', error)
      res.status(500).json({ error: (error as Error).message })
    }
  }

  private async handleGenerateContent(handler: ProxyHandler, req: Request, res: Response, stream: boolean): Promise<void> {
    const toolName = this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        res.status(500).json({ error: { code: 500, message: 'No active backend configured', status: 'INTERNAL' } })
        return
      }

      const openaiRequest = this.convertGeminiToOpenAI(req.body, backend.defaultModel)
      openaiRequest.stream = stream
      if (stream) {
        openaiRequest.stream_options = { include_usage: true }
      }
      this.prepareRequest(openaiRequest, backend)

      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      if (stream) {
        await this.handleStreamResponse(toolName, req, res, backend, openaiRequest, handler)
      } else {
        const response = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(openaiRequest)
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error(`[Gemini] Backend error: ${response.status} ${errorText}`)
          return res.status(response.status).json({ error: { code: response.status, message: errorText.slice(0, 500), status: 'INTERNAL' } })
        }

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

        const geminiResponse = this.convertOpenAIToGemini(data)
        res.json(geminiResponse)
      }
    } catch (error) {
      console.error('[Gemini] Proxy error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: { code: 500, message: (error as Error).message, status: 'INTERNAL' } })
      }
    }
  }

  private convertGeminiToOpenAI(geminiRequest: any, defaultModel: string): any {
    const messages: any[] = []

    if (geminiRequest.systemInstruction) {
      const parts = geminiRequest.systemInstruction.parts || []
      const systemText = parts
        .filter((p: any) => p.text)
        .map((p: any) => p.text)
        .join('\n')
      if (systemText) {
        messages.push({ role: 'system', content: systemText })
      }
    }

    let openaiTools: any[] | undefined
    if (geminiRequest.tools && geminiRequest.tools.length > 0) {
      openaiTools = []
      for (const tool of geminiRequest.tools) {
        if (tool.functionDeclarations) {
          for (const func of tool.functionDeclarations) {
            openaiTools.push({
              type: 'function',
              function: {
                name: func.name,
                description: func.description || '',
                parameters: func.parameters || { type: 'object', properties: {} }
              }
            })
          }
        }
      }
    }

    const pendingToolResults: any[] = []
    const flushPendingToolResults = () => {
      for (const tr of pendingToolResults) {
        messages.push(tr)
      }
      pendingToolResults.length = 0
    }

    const contents = geminiRequest.contents || []
    for (const content of contents) {
      const role = content.role === 'model' ? 'assistant' : content.role
      const parts = content.parts || []

      const textParts: string[] = []
      const toolCalls: any[] = []
      const toolResults: any[] = []

      for (const part of parts) {
        if (part.text) {
          textParts.push(part.text)
        } else if (part.functionCall) {
          const callId = `call_${part.functionCall.name}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
          toolCalls.push({
            id: callId,
            type: 'function',
            function: {
              name: part.functionCall.name,
              arguments: JSON.stringify(part.functionCall.args || {})
            }
          })
          ;(part as any)._callId = callId
        }
      }

      const callIdsByPosition = toolCalls.map(tc => tc.id)
      let responseIndex = 0

      for (const part of parts) {
        if (part.functionResponse) {
          let responseContent = ''
          if (part.functionResponse.response) {
            responseContent = typeof part.functionResponse.response === 'string'
              ? part.functionResponse.response
              : JSON.stringify(part.functionResponse.response)
          }
          const callId = callIdsByPosition[responseIndex] || `call_${part.functionResponse.name}_0`
          responseIndex++
          toolResults.push({
            role: 'tool',
            tool_call_id: callId,
            content: responseContent
          })
        }
      }

      if (toolCalls.length > 0) {
        flushPendingToolResults()
        let textContent = textParts.join('')
        textContent = cleanToolCallTags(textContent)
        const assistantMsg: any = { role: 'assistant', tool_calls: toolCalls, content: textContent || '' }
        messages.push(assistantMsg)
        for (const tr of toolResults) {
          messages.push(tr)
        }
      } else if (role === 'assistant' && textParts.length > 0) {
        flushPendingToolResults()
        let textContent = textParts.join('')
        textContent = cleanToolCallTags(textContent)
        if (textContent) {
          messages.push({ role: 'assistant', content: textContent })
        }
      } else if (textParts.length > 0 || toolResults.length > 0) {
        flushPendingToolResults()
        if (textParts.length > 0) {
          messages.push({ role, content: textParts.join('') })
        }
        for (const tr of toolResults) {
          messages.push(tr)
        }
      }
    }
    flushPendingToolResults()

    const validatedMessages = validateToolMessages(messages)

    const result: any = {
      model: defaultModel,
      messages: validatedMessages
    }

    if (openaiTools && openaiTools.length > 0) {
      result.tools = openaiTools
    }

    const genConfig = geminiRequest.generationConfig || {}
    if (genConfig.temperature !== undefined) result.temperature = genConfig.temperature
    if (genConfig.maxOutputTokens !== undefined) result.max_tokens = genConfig.maxOutputTokens
    if (genConfig.topP !== undefined) result.top_p = genConfig.topP
    if (genConfig.stopSequences !== undefined) result.stop = genConfig.stopSequences

    return result
  }

  private convertOpenAIToGemini(openaiResponse: any): any {
    const choice = openaiResponse.choices?.[0]
    const parts: any[] = []

    const textContent = cleanToolCallTags(choice?.message?.content || '')
    if (textContent) {
      parts.push({ text: textContent })
    }

    if (choice?.message?.tool_calls) {
      for (const tc of choice.message.tool_calls) {
        let args = {}
        try { args = JSON.parse(tc.function.arguments) } catch {}
        parts.push({
          functionCall: {
            name: tc.function.name,
            args
          }
        })
      }
    }

    const finishReason = choice?.finish_reason === 'stop' ? 'STOP'
      : choice?.finish_reason === 'length' ? 'MAX_TOKENS'
      : choice?.finish_reason === 'tool_calls' || choice?.finish_reason === 'function_call' ? 'STOP'
      : 'FINISH_REASON_UNSPECIFIED'

    return {
      candidates: [
        {
          content: {
            role: 'model',
            parts: parts.length > 0 ? parts : [{ text: '' }]
          },
          finishReason
        }
      ],
      usageMetadata: {
        promptTokenCount: openaiResponse.usage?.prompt_tokens || 0,
        candidatesTokenCount: openaiResponse.usage?.completion_tokens || 0,
        totalTokenCount: openaiResponse.usage?.total_tokens || 0
      }
    }
  }

  private async handleStreamResponse(
    toolName: string,
    req: Request,
    res: Response,
    backend: BackendConfig,
    openaiRequest: any,
    handler: ProxyHandler
  ): Promise<void> {
    try {
      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(openaiRequest)
      })

      if (!response.ok) {
        const errorText = await response.text()
        if (!res.headersSent) {
          res.status(response.status).json({ error: { code: response.status, message: errorText.slice(0, 500), status: 'INTERNAL' } })
        }
        return
      }

      if (!response.body) {
        if (!res.headersSent) {
          res.status(500).json({ error: 'Empty response body from backend' })
        }
        return
      }

      const useSSE = req.query.alt === 'sse'
      res.setHeader('Content-Type', useSSE ? 'text/event-stream' : 'application/json')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')
      res.setHeader('Transfer-Encoding', 'chunked')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let totalOutputTokens = 0
      let totalPromptTokens = 0

      let textBuffer = ''
      let inToolCall = false

      const streamingToolCalls: Record<number, { name: string; arguments: string }> = {}

      const sendGeminiChunk = (parts: any[]) => {
        if (parts.length === 0) return
        const geminiChunk = {
          candidates: [{ content: { role: 'model', parts } }]
        }
        if (useSSE) {
          res.write(`data: ${JSON.stringify(geminiChunk)}\n\n`)
        } else {
          res.write(JSON.stringify(geminiChunk) + '\n')
        }
      }

      const flushTextBuffer = () => {
        if (!textBuffer) return
        const cleaned = cleanToolCallTags(textBuffer)
        if (cleaned) {
          sendGeminiChunk([{ text: cleaned }])
        }
        textBuffer = ''
      }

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
                const delta = data.choices?.[0]?.delta

                if (delta?.content) {
                  textBuffer += delta.content

                  if (textBuffer.includes('<tool_calls>')) {
                    inToolCall = true
                  }

                  if (inToolCall) {
                    if (textBuffer.includes('</tool_calls>')) {
                      textBuffer = textBuffer.replace(/<tool_calls>[\s\S]*?<\/tool_calls>/, '')
                      inToolCall = false
                      flushTextBuffer()
                    }
                  } else {
                    const safeEnd = textBuffer.length - 20
                    if (safeEnd > 0) {
                      const safeText = textBuffer.slice(0, safeEnd)
                      textBuffer = textBuffer.slice(safeEnd)
                      const cleaned = cleanToolCallTags(safeText)
                      if (cleaned) {
                        sendGeminiChunk([{ text: cleaned }])
                      }
                    }
                  }
                }

                if (delta?.tool_calls) {
                  for (const tc of delta.tool_calls) {
                    const idx = tc.index ?? 0

                    if (tc.id && tc.function?.name) {
                      streamingToolCalls[idx] = { name: tc.function.name, arguments: '' }
                    }

                    if (tc.function?.arguments && streamingToolCalls[idx]) {
                      streamingToolCalls[idx].arguments += tc.function.arguments
                    }
                  }
                }

                if (data.usage?.output_tokens) totalOutputTokens = data.usage.output_tokens
                if (data.usage?.prompt_tokens) totalPromptTokens = data.usage.prompt_tokens
              } catch {
                // Ignore malformed JSON chunks
              }
            }
          }
        }
      } finally {
        reader.releaseLock()
      }

      flushTextBuffer()

      for (const idx of Object.keys(streamingToolCalls).map(Number)) {
        const tc = streamingToolCalls[idx]
        let args = {}
        try { args = JSON.parse(tc.arguments) } catch {}
        sendGeminiChunk([{
          functionCall: {
            name: tc.name,
            args
          }
        }])
      }

      const finalChunk = {
        usageMetadata: {
          promptTokenCount: totalPromptTokens,
          candidatesTokenCount: totalOutputTokens,
          totalTokenCount: totalPromptTokens + totalOutputTokens
        }
      }
      if (useSSE) {
        res.write(`data: ${JSON.stringify(finalChunk)}\n\n`)
      } else {
        res.write(JSON.stringify(finalChunk) + '\n')
      }
      res.end()

      if (totalOutputTokens > 0 || totalPromptTokens > 0) {
        const projectId = handler.resolveProjectId(toolName)
        if (projectId) {
          handler.recordTokenUsage(projectId, toolName || 'unknown', totalPromptTokens, totalOutputTokens)
        }
      }
    } catch (error) {
      console.error('Gemini stream error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      } else {
        res.end()
      }
    }
  }
}
