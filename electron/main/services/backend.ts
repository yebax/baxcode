import { app, ipcMain } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs'
import CryptoJS from 'crypto-js'
import { v4 as uuidv4 } from 'uuid'
import { getAppDataPath } from './app-config'
import { hermesService } from './hermes'
import { toolsConfigService } from './tools-config'

interface BackendConfig {
  id: string
  name: string
  provider?: string  // 供应商类型：mimo, deepseek, kimi, openai, anthropic, custom 等
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string
  defaultModel: string
  contextWindow?: number  // 上下文窗口大小（token 数）
  isActive: boolean
  createdAt: number
  updatedAt: number
}

interface BackendsData {
  version: string
  backends: BackendConfig[]
  activeBackendId: string | null      // legacy, kept for backward compat
  toolBackendMap?: Record<string, string>  // toolName -> backendId
}

const ENCRYPTION_KEY_PREFIX = 'BaxCode_'

class BackendService {
  private configPath: string = ''
  private data: BackendsData = { version: '1.0', backends: [], activeBackendId: null }
  private initialized = false

  constructor() {
    // Delay initialization until app is ready to ensure correct userData path
  }

  /**
   * Get isolated config directory for BaxCode tools
   * This prevents BaxCode from modifying user's original tool configs
   */
  getIsolatedConfigDir(toolName: string): string {
    const toolDir = getAppDataPath('tools', toolName)
    if (!existsSync(toolDir)) mkdirSync(toolDir, { recursive: true })
    return toolDir
  }

  initialize(): void {
    if (this.initialized) return
    const configDir = getAppDataPath()
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true })
    }
    this.configPath = join(configDir, 'backends.json')
    console.log('[BackendService] Config path:', this.configPath)
    this.data = this.loadConfig()
    console.log('[BackendService] Loaded', this.data.backends.length, 'backends')
    this.initialized = true
  }

  private ensureInitialized(): void {
    if (!this.initialized) {
      this.initialize()
    }
  }

  private loadConfig(): BackendsData {
    try {
      if (existsSync(this.configPath)) {
        const content = readFileSync(this.configPath, 'utf-8')
        const parsed = JSON.parse(content) as BackendsData
        // Decrypt API keys
        parsed.backends = parsed.backends.map((b) => ({
          ...b,
          apiKey: this.decrypt(b.apiKey)
        }))
        // Migrate legacy activeBackendId to toolBackendMap
        if (!parsed.toolBackendMap && parsed.activeBackendId) {
          parsed.toolBackendMap = {
            'claude-code': parsed.activeBackendId,
            'codex': parsed.activeBackendId,
            'kimi-cli': parsed.activeBackendId,
            'gemini-cli': parsed.activeBackendId,
            'qwen-code': parsed.activeBackendId,
            'hermes': parsed.activeBackendId
          }
        }
        if (!parsed.toolBackendMap) {
          parsed.toolBackendMap = {}
        }
        console.log('[BackendService] Config loaded from', this.configPath)
        return parsed
      }
    } catch (error) {
      console.error('[BackendService] Failed to load config:', error)
    }

    console.log('[BackendService] No config found, starting with empty list')
    return {
      version: '1.0',
      backends: [],
      activeBackendId: null,
      toolBackendMap: {}
    }
  }

  private saveConfig(data?: BackendsData): void {
    this.ensureInitialized()
    try {
      const dir = join(this.configPath, '..')
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }

      // Encrypt API keys before saving
      const dataToSave: BackendsData = {
        ...(data ?? this.data),
        backends: (data ?? this.data).backends.map((b) => ({
          ...b,
          apiKey: this.encrypt(b.apiKey)
        }))
      }

      writeFileSync(this.configPath, JSON.stringify(dataToSave, null, 2), 'utf-8')
      console.log('[BackendService] Config saved to', this.configPath)
    } catch (error) {
      console.error('[BackendService] Failed to save config:', error)
      throw error
    }
  }

  private getEncryptionKey(): string {
    // Use a stable machine identifier — same in dev and packaged mode
    const machineId = app.getPath('appData').split(/[\\/]/).pop() || 'default'
    return ENCRYPTION_KEY_PREFIX + machineId
  }

  private encrypt(text: string): string {
    const key = this.getEncryptionKey()
    return CryptoJS.AES.encrypt(text, key).toString()
  }

  private decrypt(encrypted: string): string {
    try {
      const key = this.getEncryptionKey()
      const bytes = CryptoJS.AES.decrypt(encrypted, key)
      return bytes.toString(CryptoJS.enc.Utf8)
    } catch {
      return ''
    }
  }

  getAll(): BackendConfig[] {
    this.ensureInitialized()
    return this.data.backends
  }

  getActive(): BackendConfig | null {
    this.ensureInitialized()
    if (!this.data.activeBackendId) return null
    return this.data.backends.find((b) => b.id === this.data.activeBackendId) || null
  }

  add(config: Omit<BackendConfig, 'id' | 'createdAt' | 'updatedAt'>): BackendConfig {
    this.ensureInitialized()
    const newBackend: BackendConfig = {
      ...config,
      id: uuidv4(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    }

    this.data.backends.push(newBackend)
    this.saveConfig()
    return newBackend
  }

  update(id: string, updates: Partial<BackendConfig>): BackendConfig | null {
    this.ensureInitialized()
    const index = this.data.backends.findIndex((b) => b.id === id)
    if (index === -1) return null

    this.data.backends[index] = {
      ...this.data.backends[index],
      ...updates,
      updatedAt: Date.now()
    }

    this.saveConfig()

    // If this backend is active for any tool, re-write tool configs
    const backend = this.data.backends[index]
    if (this.data.toolBackendMap) {
      for (const [toolName, backendId] of Object.entries(this.data.toolBackendMap)) {
        if (backendId === id) {
          console.log(`[BackendService] Backend ${backend.name} updated, re-applying to ${toolName}`)
          this.writeToolConfig(toolName, backend)
        }
      }
    }

    return backend
  }

  delete(id: string): boolean {
    this.ensureInitialized()
    const index = this.data.backends.findIndex((b) => b.id === id)
    if (index === -1) return false

    this.data.backends.splice(index, 1)

    // Remove from toolBackendMap and clear associated tool configs
    if (this.data.toolBackendMap) {
      for (const [toolName, backendId] of Object.entries(this.data.toolBackendMap)) {
        if (backendId === id) {
          delete this.data.toolBackendMap[toolName]
          this.clearToolConfig(toolName)
        }
      }
    }

    // Legacy fallback
    if (this.data.activeBackendId === id) {
      this.data.activeBackendId = this.data.backends.length > 0 ? this.data.backends[0].id : null
    }

    this.saveConfig()
    return true
  }

  private writeToolConfig(toolName: string, backend: BackendConfig): void {
    switch (toolName) {
      case 'claude-code':
        this.writeClaudeConfig(backend)
        break
      case 'codex':
        this.writeCodexConfig(backend)
        break
      case 'kimi-cli':
        this.writeKimiConfig(backend)
        break
      case 'qwen-code':
        this.writeQwenConfig(backend)
        break
      case 'gemini-cli':
        this.writeGeminiConfig(backend)
        break
      case 'codebuddy':
        this.writeCodeBuddyConfig(backend)
        break
      case 'hermes':
        this.writeHermesConfig(backend)
        break
      case 'opencode':
        this.writeOpenCodeConfig(backend)
        break
      case 'aoe-code':
        this.writeAoeConfig(backend)
        break
      case 'cline':
        this.writeClineConfig(backend)
        break
      case 'mimo-code':
        this.writeMimoConfig(backend)
        break
    }
  }

  private clearToolConfig(toolName: string): void {
    try {
      if (toolName === 'hermes') {
        const hermesDir = hermesService.getHomeDir()
        const configPath = join(hermesDir, 'config.yaml')
        const envPath = join(hermesDir, '.env')
        if (existsSync(configPath)) rmSync(configPath)
        if (existsSync(envPath)) rmSync(envPath)
        console.log(`[BackendService] Cleared Hermes config in ${hermesDir}`)
        return
      }

      // aoe-code now uses isolated config dir via AOE_HOME, handled by default path below

      const toolDir = getAppDataPath('tools', toolName)
      if (existsSync(toolDir)) {
        rmSync(toolDir, { recursive: true, force: true })
      }
      console.log(`[BackendService] Cleared isolated config for ${toolName}`)
    } catch (error) {
      console.error(`[BackendService] Failed to clear config for ${toolName}:`, error)
    }
  }

  writeClaudeConfig(backend: BackendConfig, baseUrl?: string): void {
    try {
      // Use isolated config directory to avoid modifying user's original Claude config
      const claudeDir = this.getIsolatedConfigDir('claude')
      const claudeConfigPath = join(claudeDir, 'settings.json')
      const claudeConfig = {
        env: {
          ANTHROPIC_AUTH_TOKEN: backend.apiKey,
          ...(baseUrl ? { ANTHROPIC_BASE_URL: baseUrl } : {}),
          ANTHROPIC_MODEL: backend.defaultModel,
          ANTHROPIC_DEFAULT_HAIKU_MODEL: backend.defaultModel,
          ANTHROPIC_DEFAULT_SONNET_MODEL: backend.defaultModel,
          ANTHROPIC_DEFAULT_OPUS_MODEL: backend.defaultModel,
          ANTHROPIC_REASONING_MODEL: backend.defaultModel,
          CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1',
          CLAUDE_CODE_ATTRIBUTION_HEADER: '0',
          DISABLE_AUTOUPDATER: '1'
        },
        model: 'sonnet',
        skipAutoPermissionPrompt: true,
        tui: 'fullscreen',
        teammateMode: 'in-process',
        effortLevel: 'high',
        autoUpdatesChannel: 'latest'
      }
      writeFileSync(claudeConfigPath, JSON.stringify(claudeConfig, null, 2), 'utf-8')
      console.log('[BackendService] Claude config written to', claudeConfigPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Claude config:', error)
    }
  }

  writeCodexConfig(backend: BackendConfig): void {
    try {
      // Use isolated config directory to avoid modifying user's original Codex config
      const codexDir = this.getIsolatedConfigDir('codex')
      const authPath = join(codexDir, 'auth.json')
      writeFileSync(authPath, JSON.stringify({ OPENAI_API_KEY: backend.apiKey }, null, 2), 'utf-8')

      const contextWindow = backend.contextWindow || 32768
      const autoCompactLimit = Math.floor(contextWindow * 0.9)

      const configPath = join(codexDir, 'config.toml')
      const configToml = `model_provider = "custom"
model = "${backend.defaultModel}"
disable_response_storage = true
model_context_window = ${contextWindow}
model_auto_compact_token_limit = ${autoCompactLimit}
model_reasoning_effort = "xhigh"
personality = "pragmatic"

[model_providers]
[model_providers.custom]
name = "custom"
wire_api = "responses"
requires_openai_auth = true
base_url = "${backend.openaiBaseUrl}"

[windows]
sandbox = "elevated"

[features]
multi_agent = true
`
      writeFileSync(configPath, configToml, 'utf-8')
      console.log('[BackendService] Codex config written to', configPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Codex config:', error)
    }
  }

  writeKimiConfig(backend: BackendConfig): void {
    // Kimi Code uses OAuth login (/login command), no manual API config needed
    // Only write basic settings for model preference
    try {
      // Use isolated config directory to avoid modifying user's original Kimi config
      const kimiDir = this.getIsolatedConfigDir('kimi')
      const configPath = join(kimiDir, 'config.toml')

      // Preserve existing config if present
      let existingConfig = ''
      try {
        if (existsSync(configPath)) {
          existingConfig = readFileSync(configPath, 'utf-8')
        }
      } catch { /* use empty */ }

      // Only write if no config exists (let /login handle the rest)
      if (!existingConfig.trim()) {
        const configToml = `default_model = "kimi-for-coding"
default_thinking = true
default_yolo = false
theme = "dark"
`
        writeFileSync(configPath, configToml, 'utf-8')
        console.log('[BackendService] Kimi basic config written to', configPath)
      }
    } catch (error) {
      console.error('[BackendService] Failed to write Kimi config:', error)
    }
  }

  writeQwenConfig(backend: BackendConfig): void {
    try {
      // Use isolated config directory to avoid modifying user's original Qwen config
      const qwenDir = this.getIsolatedConfigDir('qwen')
      const qwenSettingsPath = join(qwenDir, 'settings.json')

      let config: any = {}
      try {
        if (existsSync(qwenSettingsPath)) {
          config = JSON.parse(readFileSync(qwenSettingsPath, 'utf-8'))
        }
      } catch { /* use defaults */ }

      const modelName = backend.defaultModel
      const baseUrl = backend.openaiBaseUrl
      const envKey = 'OPENAI_API_KEY'

      config.env = {
        ...(config.env || {}),
        [envKey]: backend.apiKey,
        OPENAI_BASE_URL: baseUrl
      }
      config.model = { ...(config.model || {}), name: modelName }

      // Always ensure modelProviders.openai exists with correct base URL
      if (!config.modelProviders) config.modelProviders = {}
      config.modelProviders.openai = [{
        id: 'baxcode-openai',
        baseUrl,
        envKey
      }]

      config.security = {
        ...(config.security || {}),
        auth: { ...(config.security?.auth || {}), selectedType: 'openai' }
      }

      writeFileSync(qwenSettingsPath, JSON.stringify(config, null, 2), 'utf-8')
      console.log('[BackendService] Qwen Code config written to', qwenSettingsPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Qwen Code config:', error)
    }
  }

  writeGeminiConfig(backend: BackendConfig): void {
    try {
      // Use isolated config directory to avoid modifying user's original Gemini config
      const geminiDir = this.getIsolatedConfigDir('gemini')
      const geminiSettingsPath = join(geminiDir, 'settings.json')

      // Preserve existing settings (general, ui, tools, etc.)
      let config: any = {}
      try {
        if (existsSync(geminiSettingsPath)) {
          config = JSON.parse(readFileSync(geminiSettingsPath, 'utf-8'))
        }
      } catch { /* use defaults */ }

      config.apiKey = backend.apiKey
      config.model = { ...(config.model || {}), name: backend.defaultModel }
      config.security = {
        ...(config.security || {}),
        auth: { ...(config.security?.auth || {}), selectedType: 'gemini-api-key' }
      }

      writeFileSync(geminiSettingsPath, JSON.stringify(config, null, 2), 'utf-8')
      console.log('[BackendService] Gemini CLI config written to', geminiSettingsPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Gemini CLI config:', error)
    }
  }

  writeCodeBuddyConfig(backend: BackendConfig): void {
    try {
      // Use isolated config directory to avoid modifying user's original CodeBuddy config
      const codebuddyDir = this.getIsolatedConfigDir('codebuddy')
      const modelsPath = join(codebuddyDir, 'models.json')

      // Preserve existing config
      let config: any = { models: [] }
      try {
        if (existsSync(modelsPath)) {
          config = JSON.parse(readFileSync(modelsPath, 'utf-8'))
          if (!config.models) config.models = []
        }
      } catch { /* use defaults */ }

      // Normalize base URL
      let baseUrl = backend.openaiBaseUrl.trim()
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, -1)
      }
      // Remove /v1 suffix if present — CodeBuddy adds /chat/completions
      if (baseUrl.endsWith('/v1')) {
        baseUrl = baseUrl.slice(0, -3)
      }

      // Build model entry for BaxCode proxy
      const modelEntry = {
        id: backend.defaultModel || 'default',
        name: backend.defaultModel || 'default',
        vendor: backend.provider || 'custom',
        apiKey: backend.apiKey || 'baxcode-proxy',
        url: `${baseUrl}/chat/completions`,
        supportsToolCall: true,
        supportsImages: false
      }

      // Update or add BaxCode model
      const existingIndex = config.models.findIndex((m: any) => m.vendor === 'baxcode' || m.id === modelEntry.id)
      if (existingIndex >= 0) {
        config.models[existingIndex] = modelEntry
      } else {
        config.models.push(modelEntry)
      }

      writeFileSync(modelsPath, JSON.stringify(config, null, 2), 'utf-8')
      console.log('[BackendService] CodeBuddy config written to', modelsPath)
    } catch (error) {
      console.error('[BackendService] Failed to write CodeBuddy config:', error)
    }
  }

  writeHermesConfig(backend: BackendConfig, homeDir?: string): void {
    try {
      // Use the provided home directory, or fall back to the isolated config dir
      const hermesDir = homeDir || this.getIsolatedConfigDir('hermes')
      const configPath = join(hermesDir, 'config.yaml')
      const envPath = join(hermesDir, '.env')

      // Normalize base URL
      let baseUrl = backend.openaiBaseUrl.trim()
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, -1)
      }
      // Remove /v1 suffix if present — Hermes adds its own path
      if (baseUrl.endsWith('/v1')) {
        baseUrl = baseUrl.slice(0, -3)
      }

      const apiKey = backend.apiKey || 'baxcode-proxy'
      const model = backend.defaultModel || 'default'

      // Hermes expects a flat "model:" block for custom OpenAI-compatible endpoints.
      // The old "providers:" block is ignored by the Hermes CLI and causes it to
      // think no backend is configured.
      const configYaml = `model:
  provider: custom
  base_url: "${baseUrl}/v1"
  default: "${model}"
  api_key: "${apiKey}"
`
      writeFileSync(configPath, configYaml, 'utf-8')

      // Keep the .env file in sync so Hermes can also pick up the key from env.
      let envContent = ''
      if (existsSync(envPath)) {
        envContent = readFileSync(envPath, 'utf-8')
      }
      const envLines = envContent.split(/\r?\n/)
      const keyIndex = envLines.findIndex((line) => line.startsWith('OPENAI_API_KEY='))
      if (keyIndex >= 0) {
        envLines[keyIndex] = `OPENAI_API_KEY=${apiKey}`
      } else {
        envLines.push(`OPENAI_API_KEY=${apiKey}`)
      }
      writeFileSync(envPath, envLines.filter((line) => line.length > 0).join('\n') + '\n', 'utf-8')

      console.log('[BackendService] Hermes config written to', configPath, 'apiKeyLen=', apiKey.length, 'baseUrl=', baseUrl, 'model=', model)
    } catch (error) {
      console.error('[BackendService] Failed to write Hermes config:', error)
    }
  }

  writeOpenCodeConfig(backend: BackendConfig): void {
    try {
      // Use isolated config directory to avoid modifying user's original OpenCode config
      const opencodeConfigDir = this.getIsolatedConfigDir('opencode')
      const configPath = join(opencodeConfigDir, 'opencode.json')

      // Normalize base URL
      let baseUrl = backend.openaiBaseUrl.trim()
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, -1)
      }
      // Ensure /v1 suffix for OpenAI compatible
      if (!baseUrl.endsWith('/v1')) {
        baseUrl = baseUrl + '/v1'
      }

      // Preserve existing config if present
      let existingConfig: any = {}
      try {
        if (existsSync(configPath)) {
          existingConfig = JSON.parse(readFileSync(configPath, 'utf-8'))
        }
      } catch { /* use defaults */ }

      // Merge with existing config
      if (!existingConfig.provider) existingConfig.provider = {}
      existingConfig.provider['baxcode'] = {
        "npm": "@ai-sdk/openai-compatible",
        "name": backend.name || "BaxCode Backend",
        "options": {
          "baseURL": baseUrl
        },
        "models": {
          [backend.defaultModel]: {
            "name": backend.defaultModel
          }
        }
      }

      writeFileSync(configPath, JSON.stringify(existingConfig, null, 2), 'utf-8')
      console.log('[BackendService] OpenCode config written to', configPath)
    } catch (error) {
      console.error('[BackendService] Failed to write OpenCode config:', error)
    }
  }

  writeClineConfig(backend: BackendConfig): void {
    try {
      // Cline uses environment variables for API configuration
      // Config is managed via CLINE_DATA_DIR env var set in cli-tools.ts
      const clineConfigDir = this.getIsolatedConfigDir('cline')
      const configPath = join(clineConfigDir, 'settings.json')

      const config: any = {
        provider: backend.anthropicBaseUrl ? 'anthropic' : 'openai',
        apiKey: backend.apiKey,
        model: backend.defaultModel
      }

      writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
      console.log('[BackendService] Cline config written to', configPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Cline config:', error)
    }
  }

  writeMimoConfig(backend: BackendConfig): void {
    try {
      // Mimo Code reads from ~/.config/mimocode/config.json with provider format
      const { homedir } = require('os')
      const mimoConfigDir = join(homedir(), '.config', 'mimocode')
      if (!existsSync(mimoConfigDir)) mkdirSync(mimoConfigDir, { recursive: true })
      const configPath = join(mimoConfigDir, 'config.json')

      let baseUrl = (backend.openaiBaseUrl || '').trim()
      if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)
      if (!baseUrl.endsWith('/v1')) baseUrl = baseUrl + '/v1'

      // Preserve existing config if present
      let existingConfig: any = {}
      try {
        if (existsSync(configPath)) {
          existingConfig = JSON.parse(readFileSync(configPath, 'utf-8'))
        }
      } catch { /* use defaults */ }

      if (!existingConfig.provider) existingConfig.provider = {}
      existingConfig.provider['baxcode'] = {
        name: backend.name || 'BaxCode Backend',
        npm: '@ai-sdk/openai-compatible',
        api: baseUrl,
        options: {
          apiKey: backend.apiKey
        },
        models: {
          [backend.defaultModel]: {
            name: backend.defaultModel,
            attachment: true,
            reasoning: true,
            tool_call: true,
            temperature: true
          }
        }
      }

      writeFileSync(configPath, JSON.stringify(existingConfig, null, 2), 'utf-8')
      console.log('[BackendService] Mimo config written to', configPath)
    } catch (error) {
      console.error('[BackendService] Failed to write Mimo config:', error)
    }
  }

  writeAoeConfig(backend: BackendConfig): void {
    try {
      // AOE Code now supports AOE_HOME env var for config directory
      const aoeConfigDir = this.getIsolatedConfigDir('aoe')
      const configPath = join(aoeConfigDir, 'settings.json')

      let baseUrl = (backend.openaiBaseUrl || '').trim()
      if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1)
      if (!baseUrl.endsWith('/v1')) baseUrl = baseUrl + '/v1'

      const contextWindow = backend.contextWindow || 128000
      const fileReadMaxTokens = Math.floor(contextWindow * 0.7)

      const config: any = {
        provider: 'openai',
        openai: {
          baseURL: baseUrl,
          apiKey: backend.apiKey,
          model: backend.defaultModel
        },
        contextWindow,
        fileReadMaxTokens,
        fileReadMaxSizeBytes: 2097152
      }

      writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8')
      console.log('[BackendService] AOE Code config written to', configPath)
    } catch (error) {
      console.error('[BackendService] Failed to write AOE Code config:', error)
    }
  }

  setToolActive(toolName: string, backendId: string | null): boolean {
    this.ensureInitialized()

    if (!this.data.toolBackendMap) {
      this.data.toolBackendMap = {}
    }

    if (backendId === null) {
      delete this.data.toolBackendMap[toolName]
      this.clearToolConfig(toolName)
      this.saveConfig()
      console.log(`[BackendService] Cleared backend assignment for ${toolName}`)
      return true
    }

    const backend = this.data.backends.find((b) => b.id === backendId)
    if (!backend) {
      console.warn(`[BackendService] setToolActive(${toolName}) failed: backend ${backendId} not found`)
      return false
    }

    // Update legacy activeBackendId for backward compat
    this.data.activeBackendId = backendId
    this.data.backends.forEach((b) => {
      b.isActive = b.id === backendId
    })

    this.data.toolBackendMap[toolName] = backendId
    this.saveConfig()
    console.log(`[BackendService] Activating backend '${backend.name}' (${backendId}) for ${toolName}`)
    this.writeToolConfig(toolName, backend)
    return true
  }

  getToolActive(toolName: string): BackendConfig | null {
    this.ensureInitialized()
    if (!this.data.toolBackendMap) {
      console.log(`[BackendService] getToolActive(${toolName}): no toolBackendMap`)
      return null
    }
    const backendId = this.data.toolBackendMap[toolName]
    if (!backendId) {
      console.log(`[BackendService] getToolActive(${toolName}): no assignment`)
      return null
    }
    const backend = this.data.backends.find((b) => b.id === backendId) || null
    console.log(`[BackendService] getToolActive(${toolName}): ${backend ? backend.name + ' (' + backendId + ')' : 'missing backend ' + backendId}`)
    return backend
  }

  getToolBackendMap(): Record<string, string> {
    this.ensureInitialized()
    return { ...this.data.toolBackendMap }
  }

  getEnvironmentVariables(toolName?: string): Record<string, string> {
    const active = toolName ? this.getToolActive(toolName) : this.getActive()
    if (!active) return {}

    return {
      OPENAI_API_BASE: active.openaiBaseUrl,
      ANTHROPIC_BASE_URL: active.anthropicBaseUrl,
      OPENAI_API_KEY: active.apiKey
    }
  }
}

export const backendService = new BackendService()

export function registerBackendIPC(): void {
  ipcMain.handle('backend:getAll', () => {
    return backendService.getAll()
  })

  ipcMain.handle('backend:getActive', () => {
    return backendService.getActive()
  })

  ipcMain.handle('backend:add', (_, config) => {
    return backendService.add(config)
  })

  ipcMain.handle('backend:update', (_, id, updates) => {
    return backendService.update(id, updates)
  })

  ipcMain.handle('backend:delete', (_, id) => {
    return backendService.delete(id)
  })

  // Global activation: activates all enabled AI tools with the same backend
  ipcMain.handle('backend:setActive', (_, id) => {
    const enabledTools = toolsConfigService.getEnabledTools().filter((tool) => tool !== 'shell')
    let success = true
    for (const tool of enabledTools) {
      if (!backendService.setToolActive(tool, id)) success = false
    }
    return success
  })

  ipcMain.handle('backend:setToolActive', (_, toolName, backendId) => {
    return backendService.setToolActive(toolName, backendId)
  })

  ipcMain.handle('backend:getToolActive', (_, toolName) => {
    return backendService.getToolActive(toolName)
  })

  ipcMain.handle('backend:getToolBackendMap', () => {
    return backendService.getToolBackendMap()
  })

  ipcMain.handle('backend:testConnection', async (_, id) => {
    const backend = backendService.getAll().find((b) => b.id === id)
    if (!backend) return { success: false, error: 'Backend not found' }

    try {
      // Normalize URL: ensure it ends with /v1 for standard OpenAI-compatible APIs
      let baseUrl = backend.openaiBaseUrl.trim()
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, -1)
      }
      const testUrl = baseUrl + '/models'

      console.log(`[TestConnection] Testing ${testUrl}`)

      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      }
      if (backend.apiKey) {
        headers['Authorization'] = `Bearer ${backend.apiKey}`
      }
      const response = await fetch(testUrl, {
        method: 'GET',
        headers
      })

      if (response.ok) {
        return { success: true }
      }

      // Try to read error body for more details
      let errorBody = ''
      try {
        errorBody = await response.text()
      } catch {
        // ignore
      }

      return {
        success: false,
        error: `HTTP ${response.status} ${response.statusText}`,
        detail: errorBody.slice(0, 500)
      }
    } catch (error) {
      const err = error as Error
      console.error('[TestConnection] Error:', err)
      return {
        success: false,
        error: err.message || 'Network error',
        detail: err.stack || ''
      }
    }
  })

}
