import { app, ipcMain, dialog, shell } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync, readdirSync } from 'fs'
import { spawn } from 'child_process'
import { v4 as uuidv4 } from 'uuid'
import { getAppDataPath } from './app-config'

interface Project {
  id: string
  name: string
  codeDir: string
  sharedDir: string
  backendId?: string
  roles: Record<string, string>
  cleanupPolicy: '7d' | '30d' | 'permanent'
  icon?: string
  color?: string
  pinned?: boolean
  status?: 'active' | 'paused' | 'completed' | 'archived'
  createdAt: number
  updatedAt: number
}

interface ProjectsData {
  projects: Project[]
  activeProjectId: string | null
}

class ProjectService {
  private configPath: string
  private data: ProjectsData

  constructor() {
    const configDir = getAppDataPath()
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true })
    }
    this.configPath = join(configDir, 'projects.json')
    console.log('[ProjectService] Config path:', this.configPath)
    this.data = this.loadConfig()
  }

  private loadConfig(): ProjectsData {
    try {
      if (existsSync(this.configPath)) {
        const content = readFileSync(this.configPath, 'utf-8')
        return JSON.parse(content) as ProjectsData
      }
    } catch (error) {
      console.error('Failed to load project config:', error)
    }

    return {
      projects: [],
      activeProjectId: null
    }
  }

  private saveConfig(data?: ProjectsData): void {
    try {
      const dir = join(this.configPath, '..')
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      writeFileSync(this.configPath, JSON.stringify(data ?? this.data, null, 2), 'utf-8')
    } catch (error) {
      console.error('Failed to save project config:', error)
      throw error
    }
  }

  createSharedDirectory(codeDir: string): string {
    const sharedDir = join(codeDir, '.baxcode')
    const dirs = [
      sharedDir,
      join(sharedDir, 'shared'),
      join(sharedDir, 'shared', 'inputs'),
      join(sharedDir, 'shared', 'outputs'),
      join(sharedDir, 'shared', 'reports'),
      join(sharedDir, 'shared', 'exchange'),
      join(sharedDir, 'config'),
      join(sharedDir, 'roles'),
      join(sharedDir, 'team'),
      join(sharedDir, 'logs'),
      join(sharedDir, 'hermes'),
      join(sharedDir, 'hermes', 'plans'),
      join(sharedDir, 'hermes', 'docs')
    ]

    for (const dir of dirs) {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
    }

    return sharedDir
  }

  getAll(): Project[] {
    return this.data.projects
  }

  getActive(): Project | null {
    if (!this.data.activeProjectId) return null
    return this.data.projects.find((p) => p.id === this.data.activeProjectId) || null
  }

  getById(id: string): Project | null {
    return this.data.projects.find((p) => p.id === id) || null
  }

  async create(config: Omit<Project, 'id' | 'sharedDir' | 'createdAt' | 'updatedAt'>): Promise<Project> {
    // Create shared directory
    const sharedDir = this.createSharedDirectory(config.codeDir)

    const newProject: Project = {
      ...config,
      id: uuidv4(),
      sharedDir,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }

    this.data.projects.push(newProject)
    this.saveConfig()
    return newProject
  }

  update(id: string, updates: Partial<Project>): Project | null {
    const index = this.data.projects.findIndex((p) => p.id === id)
    if (index === -1) return null

    this.data.projects[index] = {
      ...this.data.projects[index],
      ...updates,
      updatedAt: Date.now()
    }

    this.saveConfig()
    return this.data.projects[index]
  }

  delete(id: string, deleteSharedDir: boolean = false): boolean {
    const index = this.data.projects.findIndex((p) => p.id === id)
    if (index === -1) return false

    const project = this.data.projects[index]

    // Optionally delete shared directory
    if (deleteSharedDir && project.sharedDir && existsSync(project.sharedDir)) {
      try {
        rmSync(project.sharedDir, { recursive: true, force: true })
      } catch (error) {
        console.error('Failed to delete shared directory:', error)
      }
    }

    this.data.projects.splice(index, 1)

    if (this.data.activeProjectId === id) {
      this.data.activeProjectId = this.data.projects.length > 0 ? this.data.projects[0].id : null
    }

    this.saveConfig()
    return true
  }

  setActive(id: string): boolean {
    const project = this.data.projects.find((p) => p.id === id)
    if (!project) return false

    this.data.activeProjectId = id
    this.saveConfig()
    return true
  }

  async selectDirectory(): Promise<string | null> {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  }

  openInExplorer(path: string): void {
    shell.openPath(path)
  }

  openInVSCode(path: string): void {
    // Try to open with VSCode; fallback to shell if not available
    const child = spawn('code', [path], { detached: true, stdio: 'ignore' })
    child.on('error', () => {
      // VSCode not found, try as shell command
      shell.openExternal(`vscode://file/${path}`)
    })
    child.unref()
  }
}

export const projectService = new ProjectService()

export function registerProjectIPC(): void {
  ipcMain.handle('project:getAll', () => {
    return projectService.getAll()
  })

  ipcMain.handle('project:getActive', () => {
    return projectService.getActive()
  })

  ipcMain.handle('project:create', async (_, config) => {
    return projectService.create(config)
  })

  ipcMain.handle('project:update', (_, id, updates) => {
    return projectService.update(id, updates)
  })

  ipcMain.handle('project:delete', (_, id, deleteSharedDir) => {
    return projectService.delete(id, deleteSharedDir)
  })

  ipcMain.handle('project:setActive', (_, id) => {
    return projectService.setActive(id)
  })

  ipcMain.handle('project:selectDirectory', async () => {
    return projectService.selectDirectory()
  })

  ipcMain.handle('project:openInExplorer', (_, path: string) => {
    projectService.openInExplorer(path)
  })

  ipcMain.handle('project:openInVSCode', (_, path: string) => {
    projectService.openInVSCode(path)
  })

  ipcMain.handle('project:getLastModified', (_, dirPath: string) => {
    try {
      if (!existsSync(dirPath)) return 0
      // Get the most recent modification time from files in the directory
      const getDirMtime = (dir: string, depth: number = 0): number => {
        if (depth > 2) return 0 // Limit recursion depth
        let latest = 0
        try {
          const stat = statSync(dir)
          latest = stat.mtimeMs
          if (stat.isDirectory()) {
            const entries = readdirSync(dir, { withFileTypes: true })
            for (const entry of entries) {
              if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.baxcode') continue
              const fullPath = join(dir, entry.name)
              const entryTime = entry.isDirectory() ? getDirMtime(fullPath, depth + 1) : statSync(fullPath).mtimeMs
              if (entryTime > latest) latest = entryTime
            }
          }
        } catch { /* skip inaccessible files */ }
        return latest
      }
      return getDirMtime(dirPath)
    } catch {
      return 0
    }
  })

  ipcMain.handle('project:getSize', (_, dirPath: string) => {
    try {
      if (!existsSync(dirPath)) return 0
      const getDirSize = (dir: string, depth: number = 0): number => {
        if (depth > 4) return 0
        let total = 0
        try {
          const entries = readdirSync(dir, { withFileTypes: true })
          for (const entry of entries) {
            if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.baxcode') continue
            const fullPath = join(dir, entry.name)
            try {
              const stat = statSync(fullPath)
              if (stat.isDirectory()) {
                total += getDirSize(fullPath, depth + 1)
              } else {
                total += stat.size
              }
            } catch { /* skip inaccessible files */ }
          }
        } catch { /* skip */ }
        return total
      }
      return getDirSize(dirPath)
    } catch {
      return 0
    }
  })
}
