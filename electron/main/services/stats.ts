import { ipcMain } from 'electron'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { getAppDataPath } from './app-config'

interface ToolStats {
  toolType: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  requestCount: number
}

interface ProjectStats {
  projectId: string
  cumulativeTimeMs: number
  sessionStartTime: number | null
  toolStats: ToolStats[]
  lastUsedAt: number
}

class StatsService {
  private statsPath: string
  private stats: Map<string, ProjectStats> = new Map()
  private saveTimer: ReturnType<typeof setTimeout> | null = null

  constructor() {
    this.statsPath = getAppDataPath('stats.json')
  }

  initialize(): void {
    const dir = getAppDataPath()
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    this.load()
  }

  private load(): void {
    if (!existsSync(this.statsPath)) return
    try {
      const data = JSON.parse(readFileSync(this.statsPath, 'utf-8'))
      for (const [key, value] of Object.entries(data)) {
        this.stats.set(key, value as ProjectStats)
      }
    } catch (err) {
      console.error('[StatsService] Failed to load stats:', err)
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      const obj: Record<string, ProjectStats> = {}
      for (const [key, value] of this.stats) {
        obj[key] = value
      }
      try {
        writeFileSync(this.statsPath, JSON.stringify(obj, null, 2), 'utf-8')
      } catch (err) {
        console.error('[StatsService] Failed to save stats:', err)
      }
    }, 500)
  }

  private getOrCreate(projectId: string): ProjectStats {
    let stats = this.stats.get(projectId)
    if (!stats) {
      stats = {
        projectId,
        cumulativeTimeMs: 0,
        sessionStartTime: null,
        toolStats: [],
        lastUsedAt: 0
      }
      this.stats.set(projectId, stats)
    }
    return stats
  }

  getStats(projectId: string): ProjectStats {
    return this.getOrCreate(projectId)
  }

  getAllStats(): Record<string, ProjectStats> {
    const obj: Record<string, ProjectStats> = {}
    for (const [key, value] of this.stats) {
      obj[key] = value
    }
    return obj
  }

  recordTokenUsage(projectId: string, toolType: string, promptTokens: number, completionTokens: number): void {
    if (!projectId) return
    const stats = this.getOrCreate(projectId)
    stats.lastUsedAt = Date.now()

    let toolStat = stats.toolStats.find((t) => t.toolType === toolType)
    if (!toolStat) {
      toolStat = {
        toolType,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        requestCount: 0
      }
      stats.toolStats.push(toolStat)
    }

    toolStat.promptTokens += promptTokens
    toolStat.completionTokens += completionTokens
    toolStat.totalTokens += promptTokens + completionTokens
    toolStat.requestCount++

    this.scheduleSave()
  }

  startSession(projectId: string): void {
    const stats = this.getOrCreate(projectId)
    if (stats.sessionStartTime === null) {
      stats.sessionStartTime = Date.now()
      this.scheduleSave()
    }
  }

  endSession(projectId: string): void {
    const stats = this.getOrCreate(projectId)
    if (stats.sessionStartTime !== null) {
      stats.cumulativeTimeMs += Date.now() - stats.sessionStartTime
      stats.sessionStartTime = null
      this.scheduleSave()
    }
  }
}

export const statsService = new StatsService()

export function registerStatsIPC(): void {
  ipcMain.handle('stats:getByProject', (_, projectId: string) => {
    return statsService.getStats(projectId)
  })

  ipcMain.handle('stats:getAll', () => {
    return statsService.getAllStats()
  })
}
