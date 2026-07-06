import { ToolAdapter, ProxyHandler } from './types'

const adapters = new Map<string, ToolAdapter>()

export function registerAdapter(adapter: ToolAdapter): void {
  adapters.set(adapter.toolName, adapter)
}

export function getAdapter(toolName: string): ToolAdapter | undefined {
  return adapters.get(toolName)
}

export function getAllAdapters(): ToolAdapter[] {
  return Array.from(adapters.values())
}

export function registerAllRoutes(app: any, handler: ProxyHandler): void {
  for (const adapter of adapters.values()) {
    adapter.registerRoutes(app, handler)
  }
}
