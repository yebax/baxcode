import { Request, Response } from 'express'

export interface BackendConfig {
  id: string
  name: string
  provider?: string
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string
  defaultModel: string
  contextWindow?: number
  isActive: boolean
  createdAt: number
  updatedAt: number
}

export interface ProxyHandler {
  getBackend(toolName?: string): BackendConfig | null
  resolveProjectId(toolName?: string): string | null
  recordTokenUsage(projectId: string, toolName: string, promptTokens: number, outputTokens: number): void
}

export interface ToolAdapter {
  readonly toolName: string
  readonly routePrefix: string
  registerRoutes(app: any, handler: ProxyHandler): void
}
