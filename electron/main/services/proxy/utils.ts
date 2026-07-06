import { BackendConfig } from './types'

export function cleanToolCallTags(text: string): string {
  return text
    .replace(/<tool_calls>[\s\S]*?<\/tool_calls>/g, '')
    .replace(/<\/?tool_calls>/g, '')
    .replace(/<\|tool_call_begin\|>[\s\S]*?<\|tool_call_end\|>/g, '')
    .replace(/<\/?thinking>/g, '')
    .trim()
}

export function extractTextContent(content: any): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return String(content || '')
  return content
    .map((block: any) => {
      if (typeof block === 'string') return block
      if (block.type === 'text' || block.type === 'input_text') return block.text || ''
      return ''
    })
    .filter(Boolean)
    .join('')
}

export function validateToolMessages(messages: any[]): any[] {
  const validToolCallIds = new Set<string>()
  const validatedMessages: any[] = []
  for (const msg of messages) {
    if (msg.role === 'assistant' && msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        validToolCallIds.add(tc.id)
      }
      validatedMessages.push(msg)
    } else if (msg.role === 'tool') {
      if (validToolCallIds.has(msg.tool_call_id)) {
        validatedMessages.push(msg)
        validToolCallIds.delete(msg.tool_call_id)
      }
    } else {
      validatedMessages.push(msg)
    }
  }
  return validatedMessages
}

export function resolveModelName(model: string, aliases?: Record<string, string>): string {
  if (!aliases || !model) return model
  return aliases[model] || model
}

export function buildBackendHeaders(backend: BackendConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  }
  if (backend.apiKey) {
    headers['Authorization'] = `Bearer ${backend.apiKey}`
  }
  return headers
}

export function isDeepSeek(backend: BackendConfig): boolean {
  return backend.provider === 'deepseek' ||
    (backend.openaiBaseUrl || '').includes('deepseek') ||
    (backend.defaultModel || '').includes('deepseek')
}

export function stripDeepSeekThinking(body: any): void {
  if (body && typeof body === 'object') {
    delete body.thinking
  }
}

export async function collectStreamResponse(body: any): Promise<any> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let lastData: any = null
  let fullContent = ''
  let usage: any = null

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
          lastData = data
          const delta = data.choices?.[0]?.delta
          if (delta?.content) {
            fullContent += delta.content
          }
          if (data.usage) {
            usage = data.usage
          }
        } catch {
          // Ignore malformed chunks
        }
      }
    }
  }

  return {
    id: lastData?.id || `chatcmpl-${Date.now()}`,
    object: 'chat.completion',
    created: lastData?.created || Math.floor(Date.now() / 1000),
    model: lastData?.model || '',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: fullContent
        },
        finish_reason: lastData?.choices?.[0]?.finish_reason || 'stop'
      }
    ],
    usage: usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  }
}
