import { app, ipcMain } from 'electron'
import { join } from 'path'
import { readFileSync, existsSync } from 'fs'

export type ToolPermission = 'auto' | 'review' | 'readonly'

interface ToolEntry {
  enabled: boolean
  permission: ToolPermission
}

export type ToolsConfig = Record<string, boolean | ToolEntry>

const DEFAULT_PERMISSION: ToolPermission = 'review'

const DEFAULT_CONFIG: Record<string, ToolEntry> = {
  'claude-code': { enabled: true, permission: DEFAULT_PERMISSION },
  'codex': { enabled: true, permission: DEFAULT_PERMISSION },
  'kimi-cli': { enabled: true, permission: DEFAULT_PERMISSION },
  'gemini-cli': { enabled: true, permission: DEFAULT_PERMISSION },
  'qwen-code': { enabled: true, permission: DEFAULT_PERMISSION },
  'codebuddy': { enabled: true, permission: DEFAULT_PERMISSION },
  'hermes': { enabled: true, permission: DEFAULT_PERMISSION },
  'opencode': { enabled: true, permission: DEFAULT_PERMISSION },
  'aoe-code': { enabled: true, permission: DEFAULT_PERMISSION },
  'cline': { enabled: true, permission: DEFAULT_PERMISSION },
  'mimo-code': { enabled: true, permission: DEFAULT_PERMISSION },
  'shell': { enabled: true, permission: 'auto' }
}

function normalizeConfig(parsed: Partial<ToolsConfig>): Record<string, ToolEntry> {
  const result: Record<string, ToolEntry> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'boolean') {
      result[key] = { enabled: value, permission: value ? DEFAULT_PERMISSION : 'auto' }
    } else if (value && typeof value === 'object') {
      result[key] = {
        enabled: value.enabled ?? false,
        permission: value.permission ?? DEFAULT_PERMISSION
      }
    }
  }
  // Fill in any missing tools from defaults so the UI always knows about them.
  for (const [key, entry] of Object.entries(DEFAULT_CONFIG)) {
    if (!result[key]) {
      result[key] = { ...entry }
    }
  }
  return result
}

class ToolsConfigService {
  private config: Record<string, ToolEntry> | null = null

  private getConfigPath(): string {
    if (app.isPackaged) {
      return join(process.resourcesPath, 'tools.json')
    }

    // In development/E2E the app path can point at dist-electron/main,
    // so try several candidates and return the first existing one.
    const candidates = [
      join(app.getAppPath(), 'resources', 'tools.json'),
      join(process.cwd(), 'resources', 'tools.json'),
      join(__dirname, '..', '..', 'resources', 'tools.json')
    ]

    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return candidate
      }
    }

    // Fallback to the first candidate so the caller logs a clear missing path.
    return candidates[0]
  }

  private loadConfig(): Record<string, ToolEntry> {
    const configPath = this.getConfigPath()
    console.log('[ToolsConfig] Looking for config at:', configPath)
    try {
      if (existsSync(configPath)) {
        const content = readFileSync(configPath, 'utf-8')
        const parsed = JSON.parse(content) as Partial<ToolsConfig>
        return normalizeConfig({ ...DEFAULT_CONFIG, ...parsed })
      }
    } catch (error) {
      console.error('[ToolsConfig] Failed to read tools.json:', error)
    }
    console.log('[ToolsConfig] No tools.json found, using defaults')
    return { ...DEFAULT_CONFIG }
  }

  private ensureLoaded(): void {
    if (!this.config) {
      this.config = this.loadConfig()
    }
  }

  getConfig(): Record<string, ToolEntry> {
    this.ensureLoaded()
    return { ...this.config! }
  }

  getEnabledTools(): string[] {
    const config = this.getConfig()
    return Object.entries(config)
      .filter(([, entry]) => entry.enabled)
      .map(([name]) => name)
  }

  getToolPermission(toolName: string): ToolPermission {
    const config = this.getConfig()
    return config[toolName]?.permission ?? DEFAULT_PERMISSION
  }

  getPermissions(): Record<string, ToolPermission> {
    const config = this.getConfig()
    const result: Record<string, ToolPermission> = {}
    for (const [name, entry] of Object.entries(config)) {
      result[name] = entry.permission
    }
    return result
  }
}

export const toolsConfigService = new ToolsConfigService()

export function registerToolsConfigIPC(): void {
  ipcMain.handle('tools-config:getEnabled', () => {
    return toolsConfigService.getEnabledTools()
  })

  ipcMain.handle('tools-config:getAll', () => {
    return toolsConfigService.getConfig()
  })

  ipcMain.handle('tools-config:getPath', () => {
    return toolsConfigService.getConfigPath()
  })

  ipcMain.handle('tools-config:getPermissions', () => {
    return toolsConfigService.getPermissions()
  })
}
