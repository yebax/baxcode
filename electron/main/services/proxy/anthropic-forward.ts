import { Request, Response } from 'express'
import { BackendConfig, ProxyHandler } from '../types'

function normalizeAnthropicBaseUrl(url: string): string {
  let base = url.trim()
  if (base.endsWith('/')) {
    base = base.slice(0, -1)
  }
  if (base.endsWith('/v1')) {
    base = base.slice(0, -3)
  }
  return base
}

function buildAnthropicHeaders(backend: BackendConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01'
  }
  if (backend.apiKey) {
    headers['x-api-key'] = backend.apiKey
    headers['Authorization'] = `Bearer ${backend.apiKey}`
  }
  return headers
}

/**
 * Forward an Anthropic Messages API request directly to the Anthropic-compatible backend.
 * Returns true if a request was forwarded, false when no anthropicBaseUrl is configured.
 */
export async function forwardAnthropicRequest(
  toolName: string,
  backend: BackendConfig,
  req: Request,
  res: Response,
  handler: ProxyHandler
): Promise<boolean> {
  if (!backend.anthropicBaseUrl) {
    return false
  }

  const targetUrl = `${normalizeAnthropicBaseUrl(backend.anthropicBaseUrl)}/v1/messages`
  const headers = buildAnthropicHeaders(backend)

  try {
    if (req.body.stream) {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(req.body)
      })

      if (!response.ok) {
        const errorText = await response.text()
        if (!res.headersSent) {
          res.status(response.status).json({ error: errorText })
        }
        return true
      }

      if (!response.body) {
        if (!res.headersSent) {
          res.status(500).json({ error: 'Empty response body from backend' })
        }
        return true
      }

      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let currentEvent: string | null = null
      let inputTokens = 0
      let outputTokens = 0

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            res.write(line + '\n')

            if (line.startsWith('event: ')) {
              currentEvent = line.slice(7).trim()
            } else if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                if (currentEvent === 'message_start' && data.message?.usage?.input_tokens) {
                  inputTokens = data.message.usage.input_tokens
                }
                if (currentEvent === 'message_delta' && data.usage?.output_tokens) {
                  outputTokens = data.usage.output_tokens
                }
              } catch {
                // ignore malformed SSE lines
              }
              currentEvent = null
            } else if (!line.trim()) {
              // Empty line is an SSE event boundary — reset to prevent leaking
              currentEvent = null
            }
          }
        }
      } finally {
        reader.releaseLock()
      }

      res.end()

      if (inputTokens > 0 || outputTokens > 0) {
        const projectId = handler.resolveProjectId(toolName)
        if (projectId) {
          handler.recordTokenUsage(projectId, toolName || 'unknown', inputTokens, outputTokens)
        }
      }
    } else {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(req.body)
      })

      if (!response.ok) {
        const errorText = await response.text()
        if (!res.headersSent) {
          res.status(response.status).json({ error: errorText })
        }
        return true
      }

      const data = await response.json()

      if (data.usage) {
        const projectId = handler.resolveProjectId(toolName)
        if (projectId) {
          handler.recordTokenUsage(
            projectId,
            toolName || 'unknown',
            data.usage.input_tokens || 0,
            data.usage.output_tokens || 0
          )
        }
      }

      res.json(data)
    }

    return true
  } catch (error) {
    console.error(`[${toolName}] Anthropic forward error:`, error)
    if (!res.headersSent) {
      res.status(500).json({ error: (error as Error).message })
    }
    return true
  }
}
