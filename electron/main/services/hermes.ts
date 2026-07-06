import { app, ipcMain } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, readdirSync, rmSync } from 'fs'
import { execSync } from 'child_process'
import { getAppDataPath } from './app-config'

interface ActivityRecord {
  timestamp: number
  type: 'create' | 'edit' | 'test' | 'deploy' | 'commit' | 'chat'
  description: string
  projectId: string
}

interface ProjectInfo {
  id: string
  name: string
  codeDir: string
  techStack?: string
  createdAt: number
}

interface HermesStatus {
  installed: boolean
  version: string | null
  configExists: boolean
  projectCount: number
}

interface HermesSettings {
  homeDir: string | null
}

interface PlanFile {
  filename: string
  title: string
  content: string
  createdAt: string
}

interface DocFile {
  filename: string
  title: string
  content: string
}

class HermesService {
  private hermesHome: string
  private cliToolsDir: string
  private settingsPath: string

  constructor() {
    this.cliToolsDir = app.isPackaged
      ? join(process.resourcesPath, 'app.asar.unpacked', 'cli-tools')
      : join(app.getAppPath(), 'cli-tools')
    this.settingsPath = join(getAppDataPath(), 'hermes-settings.json')
    const settings = this.loadSettings()
    this.hermesHome = settings.homeDir || getAppDataPath('hermes-home')
    this.ensureDir(this.hermesHome)
  }

  private loadSettings(): HermesSettings {
    try {
      if (existsSync(this.settingsPath)) {
        return JSON.parse(readFileSync(this.settingsPath, 'utf-8')) as HermesSettings
      }
    } catch (error) {
      console.error('[HermesService] Failed to load settings:', error)
    }
    return { homeDir: null }
  }

  private saveSettings(settings: HermesSettings): void {
    try {
      writeFileSync(this.settingsPath, JSON.stringify(settings, null, 2), 'utf-8')
    } catch (error) {
      console.error('[HermesService] Failed to save settings:', error)
    }
  }

  private ensureDir(dir: string): void {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }

  getHomeDir(): string {
    return this.hermesHome
  }

  setHomeDir(dir: string): void {
    this.hermesHome = dir
    this.ensureDir(dir)
    this.saveSettings({ homeDir: dir })
    console.log('[HermesService] Home directory set to:', dir)
  }

  isHomeDirSet(): boolean {
    return !!this.loadSettings().homeDir
  }

  private getHermesPath(): string | null {
    const winCmd = join(this.cliToolsDir, 'hermes.cmd')
    if (existsSync(winCmd)) return winCmd
    const exe = join(this.cliToolsDir, 'hermes.exe')
    if (existsSync(exe)) return exe
    const linuxCmd = join(this.cliToolsDir, 'hermes')
    if (existsSync(linuxCmd)) return linuxCmd
    return null
  }

  initialize(): void {
    this.ensureDir(this.hermesHome)
  }

  // Check if hermes CLI is installed (bundled exe or system PATH)
  async isHermesInstalled(): Promise<boolean> {
    if (this.getHermesPath()) return true
    try {
      const cmd = process.platform === 'win32' ? 'where hermes' : 'which hermes'
      execSync(cmd, { stdio: ['pipe', 'pipe', 'ignore'] })
      return true
    } catch {
      return false
    }
  }

  // Get hermes version
  async getHermesVersion(): Promise<string | null> {
    const hermesPath = this.getHermesPath()
    const cmd = hermesPath ? `"${hermesPath}" --version` : 'hermes --version'
    try {
      const output = execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] })
      return output.trim()
    } catch {
      return null
    }
  }

  // Get full status
  async getStatus(projectCount: number): Promise<HermesStatus> {
    const installed = await this.isHermesInstalled()
    const version = installed ? await this.getHermesVersion() : null
    const configExists = existsSync(join(this.hermesHome, 'config.yaml'))
    return { installed, version, configExists, projectCount }
  }

  // Ensure project has .hermes.md context file
  ensureProjectContext(projectDir: string, projectInfo: ProjectInfo): void {
    const hermesMdPath = join(projectDir, '.hermes.md')
    const now = new Date().toISOString().split('T')[0]

    if (existsSync(hermesMdPath)) {
      // File exists — don't overwrite, just return
      return
    }

    const content = `# 项目上下文

## 基本信息
- 项目名称：${projectInfo.name}
- 代码目录：${projectInfo.codeDir}
- 创建时间：${new Date(projectInfo.createdAt).toISOString().split('T')[0]}

## 当前状态
- 进行中任务：无
- 最近完成：无

## 工作日志
### ${now}
- 项目上下文已初始化
`
    try {
      writeFileSync(hermesMdPath, content, 'utf-8')
      console.log(`[HermesService] Created .hermes.md for project ${projectInfo.name}`)
    } catch (error) {
      console.error(`[HermesService] Failed to create .hermes.md:`, error)
    }
  }

  // Record an activity to the project's .hermes.md
  recordActivity(projectDir: string, activity: ActivityRecord): void {
    const hermesMdPath = join(projectDir, '.hermes.md')
    if (!existsSync(hermesMdPath)) return

    const date = new Date(activity.timestamp).toISOString().split('T')[0]
    const time = new Date(activity.timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    const entry = `- [${time}] ${activity.description}\n`

    try {
      const content = readFileSync(hermesMdPath, 'utf-8')

      // Check if today's section exists
      if (content.includes(`### ${date}`)) {
        // Append to existing section — find the section and add after the last entry
        const lines = content.split('\n')
        let insertIndex = -1
        let inTodaySection = false

        for (let i = 0; i < lines.length; i++) {
          if (lines[i].trim() === `### ${date}`) {
            inTodaySection = true
            continue
          }
          if (inTodaySection && lines[i].startsWith('### ')) {
            // Next date section found, insert before it
            insertIndex = i
            break
          }
          if (inTodaySection && lines[i].startsWith('- [')) {
            insertIndex = i + 1
          }
        }

        if (insertIndex === -1) {
          // No entries yet today, find end of section header
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].trim() === `### ${date}`) {
              insertIndex = i + 1
              break
            }
          }
        }

        if (insertIndex > 0) {
          lines.splice(insertIndex, 0, entry.trimEnd())
          writeFileSync(hermesMdPath, lines.join('\n'), 'utf-8')
        }
      } else {
        // Add new date section before end of file
        const updated = content.trimEnd() + `\n\n### ${date}\n${entry}`
        writeFileSync(hermesMdPath, updated, 'utf-8')
      }

      console.log(`[HermesService] Recorded activity: ${activity.description}`)
    } catch (error) {
      console.error(`[HermesService] Failed to record activity:`, error)
    }
  }

  // Generate a report by collecting project activities
  async generateReport(type: 'daily' | 'weekly' | 'monthly', projectDirs: string[]): Promise<string> {
    const now = new Date()
    let dateRange: string
    let cutoffDate: Date

    switch (type) {
      case 'daily':
        cutoffDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        dateRange = cutoffDate.toISOString().split('T')[0]
        break
      case 'weekly':
        cutoffDate = new Date(now)
        cutoffDate.setDate(cutoffDate.getDate() - 7)
        dateRange = `${cutoffDate.toISOString().split('T')[0]} ~ ${now.toISOString().split('T')[0]}`
        break
      case 'monthly':
        cutoffDate = new Date(now.getFullYear(), now.getMonth(), 1)
        dateRange = `${cutoffDate.toISOString().split('T')[0]} ~ ${now.toISOString().split('T')[0]}`
        break
    }

    const typeLabel = type === 'daily' ? '日报' : type === 'weekly' ? '周报' : '月报'
    let report = `# ${typeLabel} - ${dateRange}\n\n`

    for (const dir of projectDirs) {
      const hermesMdPath = join(dir, '.hermes.md')
      if (!existsSync(hermesMdPath)) continue

      const content = readFileSync(hermesMdPath, 'utf-8')
      const projectName = this.extractProjectName(content)

      report += `## ${projectName}\n\n`

      // Extract activities within the date range
      const activities = this.extractActivities(content, cutoffDate)
      if (activities.length === 0) {
        report += `_暂无活动记录_\n\n`
      } else {
        for (const activity of activities) {
          report += `${activity}\n`
        }
        report += '\n'
      }
    }

    // Save report
    const reportsDir = join(this.hermesHome, 'reports')
    if (!existsSync(reportsDir)) mkdirSync(reportsDir, { recursive: true })
    const reportFilename = `${type}-${now.toISOString().split('T')[0]}.md`
    const reportPath = join(reportsDir, reportFilename)
    writeFileSync(reportPath, report, 'utf-8')

    return report
  }

  private extractProjectName(content: string): string {
    const match = content.match(/项目名称[：:]\s*(.+)/)
    return match ? match[1].trim() : '未知项目'
  }

  private extractActivities(content: string, cutoffDate: Date): string[] {
    const lines = content.split('\n')
    const activities: string[] = []
    let inDateSection = false
    const cutoffStr = cutoffDate.toISOString().split('T')[0]

    for (const line of lines) {
      const dateMatch = line.match(/^### (\d{4}-\d{2}-\d{2})$/)
      if (dateMatch) {
        inDateSection = dateMatch[1] >= cutoffStr
        continue
      }
      if (inDateSection && line.startsWith('- [')) {
        activities.push(line)
      }
    }

    return activities
  }

  // Sync project index to Hermes memory
  syncProjectIndex(projects: ProjectInfo[]): void {
    const memoriesDir = join(this.hermesHome, 'memories')
    if (!existsSync(memoriesDir)) mkdirSync(memoriesDir, { recursive: true })

    const memoryPath = join(memoriesDir, 'MEMORY.md')
    let content = ''

    if (existsSync(memoryPath)) {
      content = readFileSync(memoryPath, 'utf-8')
      // Remove old project index section
      content = content.replace(/## BaxCode 项目索引[\s\S]*?(?=\n## |\n$)/g, '').trimEnd()
    }

    const projectList = projects.map((p) => `- ${p.name}: ${p.codeDir}`).join('\n')
    content += `\n\n## BaxCode 项目索引\n${projectList}\n`

    writeFileSync(memoryPath, content, 'utf-8')
    console.log(`[HermesService] Synced ${projects.length} projects to memory`)
  }

  // Initialize hermes shared directory for a project
  initProjectShared(projectDir: string, projectInfo: ProjectInfo): void {
    const hermesDir = join(projectDir, '.baxcode', 'hermes')
    const dirs = [
      hermesDir,
      join(hermesDir, 'plans'),
      join(hermesDir, 'docs')
    ]

    for (const dir of dirs) {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
    }

    // Generate initial context.md
    const contextPath = join(hermesDir, 'context.md')
    if (!existsSync(contextPath)) {
      const now = new Date().toISOString().split('T')[0]
      const content = `# ${projectInfo.name}

## 项目信息
- 项目名称：${projectInfo.name}
- 代码目录：${projectInfo.codeDir}
- 创建时间：${new Date(projectInfo.createdAt).toISOString().split('T')[0]}
${projectInfo.techStack ? `- 技术栈：${projectInfo.techStack}` : ''}

## 当前状态
- 状态：进行中
- 最后更新：${now}

## 备注
_由 Hermes Agent 自动生成，AI 工具可读写此文件。_
`
      writeFileSync(contextPath, content, 'utf-8')
    }

    // Generate initial tasks.md
    const tasksPath = join(hermesDir, 'tasks.md')
    if (!existsSync(tasksPath)) {
      const content = `# ${projectInfo.name} - 任务清单

## 待办
_暂无任务_

## 进行中
_暂无任务_

## 已完成
_暂无任务_
`
      writeFileSync(tasksPath, content, 'utf-8')
    }

    console.log(`[HermesService] Initialized hermes shared dir for ${projectInfo.name}`)
  }

  // Write a plan to the project
  writePlan(projectDir: string, plan: { title: string, content: string }): string {
    const plansDir = join(projectDir, '.baxcode', 'hermes', 'plans')
    if (!existsSync(plansDir)) mkdirSync(plansDir, { recursive: true })

    const now = new Date()
    const dateStr = now.toISOString().split('T')[0]
    const safeTitle = plan.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 50)
    const filename = `${dateStr}-${safeTitle}.md`
    const filePath = join(plansDir, filename)

    const fullContent = `# ${plan.title}

> 创建时间：${now.toLocaleString('zh-CN')}
> 创建者：Hermes Agent

${plan.content}
`
    writeFileSync(filePath, fullContent, 'utf-8')
    console.log(`[HermesService] Wrote plan: ${filename}`)
    return filename
  }

  // Get all plans for a project
  getPlans(projectDir: string): PlanFile[] {
    const plansDir = join(projectDir, '.baxcode', 'hermes', 'plans')
    if (!existsSync(plansDir)) return []

    const files = readdirSync(plansDir).filter((f) => f.endsWith('.md')).sort().reverse()
    return files.map((filename) => {
      const content = readFileSync(join(plansDir, filename), 'utf-8')
      const titleMatch = content.match(/^# (.+)/)
      const dateMatch = filename.match(/^(\d{4}-\d{2}-\d{2})/)
      return {
        filename,
        title: titleMatch ? titleMatch[1] : filename.replace('.md', ''),
        content,
        createdAt: dateMatch ? dateMatch[1] : ''
      }
    })
  }

  // Write a document to the project
  writeDoc(projectDir: string, doc: { title: string, content: string }): string {
    const docsDir = join(projectDir, '.baxcode', 'hermes', 'docs')
    if (!existsSync(docsDir)) mkdirSync(docsDir, { recursive: true })

    const safeTitle = doc.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 50)
    const filename = `${safeTitle}.md`
    const filePath = join(docsDir, filename)

    const fullContent = `# ${doc.title}

> 更新时间：${new Date().toLocaleString('zh-CN')}

${doc.content}
`
    writeFileSync(filePath, fullContent, 'utf-8')
    console.log(`[HermesService] Wrote doc: ${filename}`)
    return filename
  }

  // Get all docs for a project
  getDocs(projectDir: string): DocFile[] {
    const docsDir = join(projectDir, '.baxcode', 'hermes', 'docs')
    if (!existsSync(docsDir)) return []

    const files = readdirSync(docsDir).filter((f) => f.endsWith('.md')).sort().reverse()
    return files.map((filename) => {
      const content = readFileSync(join(docsDir, filename), 'utf-8')
      const titleMatch = content.match(/^# (.+)/)
      return {
        filename,
        title: titleMatch ? titleMatch[1] : filename.replace('.md', ''),
        content
      }
    })
  }

  // Write tasks to the project
  writeTasks(projectDir: string, content: string): void {
    const tasksPath = join(projectDir, '.baxcode', 'hermes', 'tasks.md')
    const dir = join(projectDir, '.baxcode', 'hermes')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(tasksPath, content, 'utf-8')
    console.log(`[HermesService] Wrote tasks for project at ${projectDir}`)
  }

  // Get tasks for a project
  getTasks(projectDir: string): string {
    const tasksPath = join(projectDir, '.baxcode', 'hermes', 'tasks.md')
    if (!existsSync(tasksPath)) return ''
    return readFileSync(tasksPath, 'utf-8')
  }

  // Get project status (written by AI tools)
  getProjectStatus(projectDir: string): string {
    const statusPath = join(projectDir, '.baxcode', 'hermes', 'status.md')
    if (!existsSync(statusPath)) return ''
    return readFileSync(statusPath, 'utf-8')
  }

  // Generate dashboard aggregating all project statuses
  generateDashboard(projects: ProjectInfo[]): string {
    const now = new Date()
    const dateStr = now.toISOString().split('T')[0]

    let dashboard = `# 项目总览

> 更新时间：${now.toLocaleString('zh-CN')}
> 项目总数：${projects.length}

---

`

    for (const project of projects) {
      const hermesDir = join(project.codeDir, '.baxcode', 'hermes')
      dashboard += `## ${project.name}\n\n`

      // Read context
      const contextPath = join(hermesDir, 'context.md')
      if (existsSync(contextPath)) {
        const context = readFileSync(contextPath, 'utf-8')
        // Extract status line
        const statusMatch = context.match(/状态[：:]\s*(.+)/)
        if (statusMatch) {
          dashboard += `**状态**：${statusMatch[1]}\n\n`
        }
      }

      // Read status (written by AI tools)
      const statusPath = join(hermesDir, 'status.md')
      if (existsSync(statusPath)) {
        const status = readFileSync(statusPath, 'utf-8')
        dashboard += `### 进度报告\n${status}\n\n`
      } else {
        dashboard += `_暂无进度报告_\n\n`
      }

      // Read tasks summary
      const tasksPath = join(hermesDir, 'tasks.md')
      if (existsSync(tasksPath)) {
        const tasks = readFileSync(tasksPath, 'utf-8')
        // Count tasks
        const todoMatch = tasks.match(/## 待办\n([\s\S]*?)(?=\n## |$)/)
        const doingMatch = tasks.match(/## 进行中\n([\s\S]*?)(?=\n## |$)/)
        const doneMatch = tasks.match(/## 已完成\n([\s\S]*?)(?=\n## |$)/)
        const todoCount = todoMatch ? (todoMatch[1].match(/^- /gm) || []).length : 0
        const doingCount = doingMatch ? (doingMatch[1].match(/^- /gm) || []).length : 0
        const doneCount = doneMatch ? (doneMatch[1].match(/^- /gm) || []).length : 0

        if (todoCount + doingCount + doneCount > 0) {
          dashboard += `**任务**：待办 ${todoCount} / 进行中 ${doingCount} / 已完成 ${doneCount}\n\n`
        }
      }

      dashboard += '---\n\n'
    }

    // Save dashboard
    const dashboardDir = join(this.hermesHome, 'dashboard')
    if (!existsSync(dashboardDir)) mkdirSync(dashboardDir, { recursive: true })
    const dashboardPath = join(dashboardDir, 'project-dashboard.md')
    writeFileSync(dashboardPath, dashboard, 'utf-8')
    console.log(`[HermesService] Generated dashboard for ${projects.length} projects`)

    return dashboard
  }

  // Reset Hermes home: keep the model/backend config (config.yaml + .env) but
  // clear all runtime data (sessions, memories, checkpoints, reports, etc.).
  resetConfig(): void {
    if (!existsSync(this.hermesHome)) {
      this.ensureDir(this.hermesHome)
      return
    }

    const keepFiles = new Set(['config.yaml', '.env'])
    const entries = readdirSync(this.hermesHome, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = join(this.hermesHome, entry.name)
      if (entry.isDirectory()) {
        rmSync(fullPath, { recursive: true, force: true })
      } else if (entry.isFile() && !keepFiles.has(entry.name)) {
        rmSync(fullPath, { force: true })
      }
    }

    this.ensureDir(this.hermesHome)
    console.log(`[HermesService] Reset Hermes home at ${this.hermesHome}, kept config.yaml and .env`)
  }

}

export const hermesService = new HermesService()

export function registerHermesIPC(): void {
  ipcMain.handle('hermes:isInstalled', async () => {
    return hermesService.isHermesInstalled()
  })

  ipcMain.handle('hermes:getStatus', async (_, projectCount: number) => {
    return hermesService.getStatus(projectCount)
  })

  ipcMain.handle('hermes:getHomeDir', () => {
    return hermesService.getHomeDir()
  })

  ipcMain.handle('hermes:setHomeDir', (_, dir: string) => {
    hermesService.setHomeDir(dir)
  })

  ipcMain.handle('hermes:isHomeDirSet', () => {
    return hermesService.isHomeDirSet()
  })

  ipcMain.handle('hermes:ensureContext', (_, projectDir: string, projectInfo: ProjectInfo) => {
    return hermesService.ensureProjectContext(projectDir, projectInfo)
  })

  ipcMain.handle('hermes:recordActivity', (_, projectDir: string, activity: ActivityRecord) => {
    return hermesService.recordActivity(projectDir, activity)
  })

  ipcMain.handle('hermes:generateReport', async (_, type: 'daily' | 'weekly' | 'monthly', projectDirs: string[]) => {
    return hermesService.generateReport(type, projectDirs)
  })

  ipcMain.handle('hermes:syncProjects', (_, projects: ProjectInfo[]) => {
    return hermesService.syncProjectIndex(projects)
  })

  ipcMain.handle('hermes:initProjectShared', (_, projectDir: string, projectInfo: ProjectInfo) => {
    return hermesService.initProjectShared(projectDir, projectInfo)
  })

  ipcMain.handle('hermes:writePlan', (_, projectDir: string, plan: { title: string, content: string }) => {
    return hermesService.writePlan(projectDir, plan)
  })

  ipcMain.handle('hermes:getPlans', (_, projectDir: string) => {
    return hermesService.getPlans(projectDir)
  })

  ipcMain.handle('hermes:writeDoc', (_, projectDir: string, doc: { title: string, content: string }) => {
    return hermesService.writeDoc(projectDir, doc)
  })

  ipcMain.handle('hermes:getDocs', (_, projectDir: string) => {
    return hermesService.getDocs(projectDir)
  })

  ipcMain.handle('hermes:writeTasks', (_, projectDir: string, content: string) => {
    return hermesService.writeTasks(projectDir, content)
  })

  ipcMain.handle('hermes:getTasks', (_, projectDir: string) => {
    return hermesService.getTasks(projectDir)
  })

  ipcMain.handle('hermes:getProjectStatus', (_, projectDir: string) => {
    return hermesService.getProjectStatus(projectDir)
  })

  ipcMain.handle('hermes:generateDashboard', (_, projects: ProjectInfo[]) => {
    return hermesService.generateDashboard(projects)
  })

  ipcMain.handle('hermes:resetConfig', () => {
    return hermesService.resetConfig()
  })
}
