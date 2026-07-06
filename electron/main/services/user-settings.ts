import { readFileSync, writeFileSync, existsSync } from 'fs'
import { getAppDataPath } from './app-config'

export interface UserSettings {
  theme: 'dark' | 'light'
  locale: 'zh-CN' | 'en-US'
  devMode: boolean
  pinnedTools: string[]
}

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'dark',
  locale: 'zh-CN',
  devMode: false,
  pinnedTools: ['claude-code', 'codex', 'qwen-code', 'opencode', 'aoe-code']
}

class UserSettingsService {
  private settings: UserSettings
  private configPath: string

  constructor() {
    this.configPath = getAppDataPath('user-settings.json')
    this.settings = this.load()
  }

  private load(): UserSettings {
    try {
      if (existsSync(this.configPath)) {
        const raw = readFileSync(this.configPath, 'utf-8')
        const parsed = JSON.parse(raw)
        return { ...DEFAULT_SETTINGS, ...parsed }
      }
    } catch (error) {
      console.error('[UserSettings] Failed to load settings:', error)
    }
    return { ...DEFAULT_SETTINGS }
  }

  private save(): void {
    try {
      writeFileSync(this.configPath, JSON.stringify(this.settings, null, 2), 'utf-8')
    } catch (error) {
      console.error('[UserSettings] Failed to save settings:', error)
    }
  }

  getAll(): UserSettings {
    return { ...this.settings }
  }

  get<K extends keyof UserSettings>(key: K): UserSettings[K] {
    return this.settings[key]
  }

  set<K extends keyof UserSettings>(key: K, value: UserSettings[K]): void {
    this.settings[key] = value
    this.save()
  }
}

export const userSettingsService = new UserSettingsService()
