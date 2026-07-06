import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'
import { BaseAdapter } from './base'
import { extractTextContent } from '../utils'

export class CodexAdapter extends BaseAdapter {
  readonly toolName = 'codex'
  readonly routePrefix = '/tool/codex'

  registerRoutes(app: any, handler: ProxyHandler): void {
    app.post(`${this.routePrefix}/v1/responses`, async (req: Request, res: Response) => {
      await this.handleResponses(handler, req, res)
    })
  }

  private async handleResponses(handler: ProxyHandler, req: Request, res: Response): Promise<void> {
    const toolName = req.params?.toolName || this.toolName
    try {
      const backend = handler.getBackend(toolName)
      if (!backend) {
        return res.status(500).json({ error: 'No active backend configured' })
      }

      const responsesRequest = req.body
      if (!responsesRequest || typeof responsesRequest !== 'object') {
        return res.status(400).json({ error: 'Missing or invalid request body' })
      }

      const chatRequest = this.convertResponsesToChatCompletions(responsesRequest, backend.defaultModel)
      this.prepareRequest(chatRequest, backend)

      if (chatRequest.stream) {
        chatRequest.stream_options = { include_usage: true }
      }

      const headers = this.getHeaders(backend)
      const targetUrl = this.getTargetUrl(backend)

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(chatRequest)
      })

      if (!response.ok) {
        const errorText = await response.text()
        return res.status(response.status).json({ error: errorText })
      }

      if (chatRequest.stream && response.body) {
        await this.handleResponsesStream(toolName, res, response.body, responsesRequest, backend, handler)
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

        const responsesData = this.convertChatCompletionsToResponses(chatData, responsesRequest)
        res.json(responsesData)
      }
    } catch (error) {
      console.error('Codex responses error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: (error as Error).message })
      }
    }
  }

  private convertResponsesToChatCompletions(responsesRequest: any, defaultModel: string): any {
    const result: any = {
      model: defaultModel || responsesRequest.model,
      messages: []
    }

    if (responsesRequest.tools && responsesRequest.tools.length > 0) {
      result.tools = responsesRequest.tools
        .filter((t: any) => t.type === 'function' && t.name)
        .map((t: any) => ({
          type: 'function',
          function: {
            name: t.name,
            description: t.description || '',
            parameters: t.parameters || { type: 'object', properties: {} }
          }
        }))
    }

    const input = responsesRequest.input
    if (Array.isArray(input)) {
      for (const msg of input) {
        if (typeof msg === 'string') {
          result.messages.push({ role: 'user', content: msg })
          continue
        }
        if (typeof msg !== 'object' || !msg.type) continue

        if (msg.type === 'message') {
          const role = msg.role === 'developer' ? 'system' : (msg.role || 'user')
          const textParts: string[] = []
          const toolCalls: any[] = []

          if (Array.isArray(msg.content)) {
            for (const part of msg.content) {
              if (part.type === 'input_text' || part.type === 'output_text' || part.type === 'text') {
                textParts.push(part.text || '')
              } else if (part.type === 'function_call') {
                toolCalls.push({
                  id: part.call_id || `call_${Date.now()}`,
                  type: 'function',
                  function: {
                    name: part.name,
                    arguments: typeof part.arguments === 'string' ? part.arguments : JSON.stringify(part.arguments || {})
                  }
                })
              }
            }
          } else if (typeof msg.content === 'string') {
            textParts.push(msg.content)
          }

          if (toolCalls.length > 0) {
            const assistantMsg: any = { role: 'assistant', tool_calls: toolCalls }
            if (textParts.length > 0) {
              assistantMsg.content = textParts.join('')
            }
            result.messages.push(assistantMsg)
          } else if (textParts.length > 0) {
            result.messages.push({ role, content: textParts.join('') })
          }
        } else if (msg.type === 'function_call_output') {
          let output = msg.output || ''
          if (typeof output === 'object') {
            try { output = JSON.stringify(output) } catch {}
          }
          result.messages.push({
            role: 'tool',
            tool_call_id: msg.call_id,
            content: String(output)
          })
        }
      }
    } else if (typeof input === 'string') {
      result.messages.push({ role: 'user', content: input })
    }

    if (responsesRequest.temperature !== undefined) {
      result.temperature = responsesRequest.temperature
    }
    if (responsesRequest.max_output_tokens !== undefined) {
      result.max_tokens = responsesRequest.max_output_tokens
    }
    if (responsesRequest.top_p !== undefined) {
      result.top_p = responsesRequest.top_p
    }
    if (responsesRequest.stream !== undefined) {
      result.stream = responsesRequest.stream
    }

    if (responsesRequest.instructions) {
      const instructionText = typeof responsesRequest.instructions === 'string'
        ? responsesRequest.instructions
        : extractTextContent(responsesRequest.instructions)
      result.messages.unshift({ role: 'system', content: instructionText })
    }

    return result
  }

  private convertChatCompletionsToResponses(chatData: any, originalRequest: any): any {
    const choice = chatData.choices?.[0]
    const outputContent: any[] = []

    if (choice?.message?.content) {
      outputContent.push({
        type: 'output_text',
        text: choice.message.content
      })
    }

    if (choice?.message?.tool_calls) {
      for (const tc of choice.message.tool_calls) {
        outputContent.push({
          type: 'function_call',
          id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          call_id: tc.id,
          name: tc.function.name,
          arguments: tc.function.arguments
        })
      }
    }

    const finishReason = choice?.finish_reason
    let status = 'completed'
    if (finishReason === 'length') {
      status = 'incomplete'
    }

    return {
      id: `resp_${chatData.id || Date.now()}`,
      object: 'response',
      created: chatData.created || Math.floor(Date.now() / 1000),
      model: chatData.model || originalRequest.model,
      output: outputContent.length > 0 ? outputContent : [
        { type: 'output_text', text: '' }
      ],
      usage: {
        input_tokens: chatData.usage?.prompt_tokens || 0,
        output_tokens: chatData.usage?.completion_tokens || 0,
        total_tokens: chatData.usage?.total_tokens || 0
      },
      status
    }
  }

  private async handleResponsesStream(
    toolName: string,
    res: Response,
    body: any,
    originalRequest: any,
    backend: BackendConfig,
    handler: ProxyHandler
  ): Promise<void> {
    const responseId = `resp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    const model = backend.defaultModel || originalRequest.model || ''

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')

    const sendEvent = (type: string, data: any) => {
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    sendEvent('response.created', {
      type: 'response.created',
      response: { id: responseId, object: 'response', created_at: Math.floor(Date.now() / 1000), model, output: [], status: 'in_progress' }
    })

    sendEvent('response.in_progress', {
      type: 'response.in_progress',
      response: { id: responseId, object: 'response', created_at: Math.floor(Date.now() / 1000), model, output: [], status: 'in_progress' }
    })

    let outputIndex = 0
    sendEvent('response.output_item.added', {
      type: 'response.output_item.added',
      output_index: outputIndex,
      item: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', content: [] }
    })

    sendEvent('response.content_part.added', {
      type: 'response.content_part.added',
      output_index: outputIndex,
      content_index: 0,
      part: { type: 'output_text', text: '' }
    })

    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullContent = ''
    let totalOutputTokens = 0
    let totalPromptTokens = 0
    let textBlockClosed = false

    const streamingToolCalls: Record<number, { id: string; name: string; arguments: string; outputIndex: number }> = {}
    let toolCallCounter = 0

    const closeTextBlock = () => {
      if (!textBlockClosed) {
        sendEvent('response.content_part.done', {
          type: 'response.content_part.done',
          output_index: outputIndex,
          content_index: 0,
          part: { type: 'output_text', text: fullContent }
        })
        sendEvent('response.output_item.done', {
          type: 'response.output_item.done',
          output_index: outputIndex,
          item: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', content: [{ type: 'output_text', text: fullContent }], status: 'completed' }
        })
        textBlockClosed = true
      }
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
                fullContent += delta.content
                sendEvent('response.output_text.delta', {
                  type: 'response.output_text.delta',
                  output_index: outputIndex,
                  content_index: 0,
                  delta: { type: 'output_text_delta', text: delta.content }
                })
              }

              if (delta?.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const idx = tc.index ?? toolCallCounter

                  if (tc.id && tc.function?.name) {
                    closeTextBlock()
                    outputIndex++
                    toolCallCounter = idx + 1
                    streamingToolCalls[idx] = { id: tc.id, name: tc.function.name, arguments: '', outputIndex }

                    sendEvent('response.output_item.added', {
                      type: 'response.output_item.added',
                      output_index: outputIndex,
                      item: { id: `fc_${Date.now()}_${idx}`, type: 'function_call', call_id: tc.id, name: tc.function.name, arguments: '' }
                    })
                  }

                  if (tc.function?.arguments && streamingToolCalls[idx]) {
                    streamingToolCalls[idx].arguments += tc.function.arguments
                    sendEvent('response.function_call_arguments.delta', {
                      type: 'response.function_call_arguments.delta',
                      output_index: streamingToolCalls[idx].outputIndex,
                      delta: { type: 'function_call_arguments_delta', arguments: tc.function.arguments }
                    })
                  }
                }
              }

              if (data.choices?.[0]?.finish_reason) {
                // finish reason tracked
              }
              if (data.usage?.output_tokens) totalOutputTokens = data.usage.output_tokens
              if (data.usage?.prompt_tokens) totalPromptTokens = data.usage.prompt_tokens
            } catch {
              // Ignore malformed chunks
            }
          }
        }
      }
    } finally {
      reader.releaseLock()
    }

    closeTextBlock()

    for (const idx of Object.keys(streamingToolCalls).map(Number)) {
      const tc = streamingToolCalls[idx]
      sendEvent('response.function_call_arguments.done', {
        type: 'response.function_call_arguments.done',
        output_index: tc.outputIndex,
        arguments: tc.arguments
      })
      sendEvent('response.output_item.done', {
        type: 'response.output_item.done',
        output_index: tc.outputIndex,
        item: { id: `fc_${Date.now()}_${idx}`, type: 'function_call', call_id: tc.id, name: tc.name, arguments: tc.arguments, status: 'completed' }
      })
    }

    const outputItems: any[] = [
      { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: fullContent }] }
    ]
    for (const idx of Object.keys(streamingToolCalls).map(Number)) {
      const tc = streamingToolCalls[idx]
      outputItems.push({
        type: 'function_call',
        id: `fc_${Date.now()}_${idx}`,
        call_id: tc.id,
        name: tc.name,
        arguments: tc.arguments
      })
    }

    sendEvent('response.completed', {
      type: 'response.completed',
      response: {
        id: responseId,
        object: 'response',
        created_at: Math.floor(Date.now() / 1000),
        model,
        output: outputItems,
        usage: {
          input_tokens: totalPromptTokens,
          output_tokens: totalOutputTokens,
          total_tokens: totalPromptTokens + totalOutputTokens
        },
        status: 'completed'
      }
    })

    res.end()

    if (totalOutputTokens > 0 || totalPromptTokens > 0) {
      const projectId = handler.resolveProjectId(toolName)
      if (projectId) {
        handler.recordTokenUsage(projectId, toolName || 'unknown', totalPromptTokens, totalOutputTokens)
      }
    }
  }
}
