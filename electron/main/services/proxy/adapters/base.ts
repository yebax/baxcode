import { BackendConfig, ProxyHandler, ToolAdapter } from '../types'
import { isDeepSeek, stripDeepSeekThinking, buildBackendHeaders } from '../utils'

export abstract class BaseAdapter implements ToolAdapter {
  abstract readonly toolName: string
  abstract readonly routePrefix: string
  abstract registerRoutes(app: any, handler: ProxyHandler): void

  protected prepareRequest(body: any, backend: BackendConfig): void {
    if (isDeepSeek(backend)) {
      stripDeepSeekThinking(body)
    }
  }

  protected getHeaders(backend: BackendConfig): Record<string, string> {
    return buildBackendHeaders(backend)
  }

  protected getTargetUrl(backend: BackendConfig): string {
    return `${backend.openaiBaseUrl}/chat/completions`
  }
}
