import { app, ipcMain, dialog, shell } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync, rmSync } from 'fs'
import AdmZip from 'adm-zip'
import { getAppDataPath } from './app-config'

interface Role {
  id: string
  name: string
  icon: string
  iconBg?: string
  promptPath: string
  isBuiltin: boolean
  nameKey?: string
  hidden?: boolean
  skills?: string[]
  wikiIds?: string[]
  workflowIds?: string[]
  createdAt: number
  updatedAt: number
}

interface RolesData {
  roles: Role[]
}

function getBuiltinPromptsDir(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'roles')
  }
  // Development: vite-plugin-electron bundles main process to dist-electron/main/
  return join(__dirname, '../../resources/roles')
}

function getBuiltinRoleDir(roleId: string): string {
  return join(getBuiltinPromptsDir(), roleId)
}

function copyDir(src: string, dest: string): void {
  if (!existsSync(dest)) {
    mkdirSync(dest, { recursive: true })
  }
  const entries = readdirSync(src, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = join(src, entry.name)
    const destPath = join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath)
    } else {
      copyFileSync(srcPath, destPath)
    }
  }
}

function listFilesRecursive(dir: string, prefix: string = ''): string[] {
  const results: string[] = []
  if (!existsSync(dir)) return results
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(fullPath, relativePath))
    } else {
      results.push(relativePath)
    }
  }
  return results
}

const ROLE_ICONS: Record<string, string> = {
  'java-expert': '☕',
  'vue-expert': '💚',
  'python-expert': '🐍',
  'architect': '🏗️',
  'product-manager': '📊',
  'AI-LLM应用开发专家': '🧠',
  'API设计专家': '🔗',
  'DevOps工程师': '🔧',
  '代码审查员': '🔍',
  '全栈开发专家': '🌐',
  '前端体验专家': '🎨',
  '安全工程师': '🛡️',
  '性能优化专家': '⚡',
  '技术文档工程师': '📝',
  '数据库专家': '🗄️',
  '架构师': '🏗️',
  '测试工程师': '🧪',
  '调试专家': '🐛',
  '重构专家': '🔄',
  '需求分析师': '📋',
  '代码文档专家': '📄',
  '全栈架构师': '🏛️',
  '白盒测试专家': '🔬',
  '算法工程师': '🧮',
  '项目管理文档专家': '📅',
  '黑盒测试专家': '🎯'
}

function scanBuiltinRoles(): Role[] {
  const rolesDir = getBuiltinPromptsDir()
  if (!existsSync(rolesDir)) return []

  const now = Date.now()
  try {
    const entries = readdirSync(rolesDir, { withFileTypes: true })
    return entries
      .filter((e) => {
        if (!e.isDirectory()) return false
        return existsSync(join(rolesDir, e.name, 'system.md'))
      })
      .map((e) => ({
        id: e.name,
        name: e.name,
        icon: ROLE_ICONS[e.name] || '🤖',
        promptPath: e.name,
        isBuiltin: true,
        hidden: existsSync(join(rolesDir, e.name, '.hidden')),
        createdAt: now,
        updatedAt: now
      }))
  } catch (error) {
    console.error('Failed to scan builtin roles:', error)
    return []
  }
}

const builtinRoles: Role[] = scanBuiltinRoles()

class RoleService {
  private configPath: string
  private data: RolesData

  constructor() {
    const configDir = getAppDataPath()
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true })
    }
    this.configPath = join(configDir, 'roles.json')
    this.data = this.loadConfig()
  }

  private loadConfig(): RolesData {
    try {
      if (existsSync(this.configPath)) {
        const content = readFileSync(this.configPath, 'utf-8')
        const parsed = JSON.parse(content) as RolesData
        const customRoles = parsed.roles.filter((r) => !r.isBuiltin)
        return {
          roles: [...builtinRoles, ...customRoles]
        }
      }
    } catch (error) {
      console.error('Failed to load role config:', error)
    }

    return {
      roles: [...builtinRoles]
    }
  }

  private saveConfig(): void {
    try {
      const dir = join(this.configPath, '..')
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      const customRoles = this.data.roles.filter((r) => !r.isBuiltin)
      writeFileSync(this.configPath, JSON.stringify({ roles: customRoles }, null, 2), 'utf-8')
    } catch (error) {
      console.error('Failed to save role config:', error)
      throw error
    }
  }

  getAll(): Role[] {
    return this.data.roles
  }

  getById(id: string): Role | null {
    return this.data.roles.find((r) => r.id === id) || null
  }

  getPrompt(roleId: string): string {
    const role = this.getById(roleId)
    if (!role) return ''
    const filePath = join(getBuiltinRoleDir(roleId), 'system.md')
    try {
      if (existsSync(filePath)) {
        return readFileSync(filePath, 'utf-8')
      }
    } catch (error) {
      console.error(`Failed to read prompt for role ${roleId}:`, error)
    }
    return ''
  }

  getProfile(roleId: string): string {
    const role = this.getById(roleId)
    if (!role) return ''
    const filePath = join(getBuiltinRoleDir(roleId), 'profile.md')
    try {
      if (existsSync(filePath)) {
        return readFileSync(filePath, 'utf-8')
      }
    } catch (error) {
      console.error(`Failed to read profile for role ${roleId}:`, error)
    }
    return ''
  }

  async copyRoleToProject(projectDir: string, roleId: string): Promise<boolean> {
    const role = this.getById(roleId)
    if (!role) return false

    // Try builtin first, then custom
    let srcDir = getBuiltinRoleDir(roleId)
    if (!existsSync(srcDir)) {
      srcDir = this.getCustomRoleDir(roleId)
    }
    if (!existsSync(srcDir)) {
      console.error(`Role directory not found: ${srcDir}`)
      return false
    }

    const destDir = join(projectDir, '.baxcode', 'roles', roleId)
    try {
      copyDir(srcDir, destDir)
      // Backward compatibility: generate INDEX.md for old roles that don't have it
      if (!existsSync(join(destDir, 'INDEX.md'))) {
        this.generateRoleIndex(role, destDir)
      }
      return true
    } catch (error) {
      console.error(`Failed to copy role ${roleId} to project:`, error)
      return false
    }
  }

  async generateInitPrompt(projectDir: string, roleId: string): Promise<string> {
    const role = this.getById(roleId)
    if (!role) return ''

    const roleDir = join(projectDir, '.baxcode', 'roles', roleId)
    const systemPath = join(roleDir, 'system.md')
    const profilePath = join(roleDir, 'profile.md')
    const skillsDir = join(roleDir, 'skills')
    const toolsDir = join(roleDir, 'tools')

    let systemContent = ''
    try {
      if (existsSync(systemPath)) {
        systemContent = readFileSync(systemPath, 'utf-8')
      }
    } catch {
      // ignore
    }

    let profileContent = ''
    try {
      if (existsSync(profilePath)) {
        profileContent = readFileSync(profilePath, 'utf-8')
      }
    } catch {
      // ignore
    }

    const skillFiles = listFilesRecursive(skillsDir, 'skills')
    const toolFiles = listFilesRecursive(toolsDir, 'tools')

    const allFiles = [...skillFiles, ...toolFiles].map((f) => join(roleDir, f))

    let prompt = `# 角色初始化：${role.name}\n\n`
    prompt += `你是 ${role.name}。请基于以下系统提示词工作：\n\n`
    prompt += `---\n\n`
    prompt += `## 系统提示词\n\n${systemContent}\n\n`

    if (profileContent) {
      prompt += `---\n\n`
      prompt += `## 角色档案\n\n${profileContent}\n\n`
    }

    if (allFiles.length > 0) {
      prompt += `---\n\n`
      prompt += `## 技能与工具参考文件\n\n`
      for (const file of allFiles) {
        prompt += `- ${file}\n`
      }
      prompt += `\n如需深入了解某项技能或工具，请阅读上述文件。\n`
    }

    return prompt
  }

  async clearRolesFromProject(projectDir: string): Promise<void> {
    const rolesDir = join(projectDir, '.baxcode', 'roles')
    if (existsSync(rolesDir)) {
      try {
        rmSync(rolesDir, { recursive: true, force: true })
      } catch (error) {
        console.error('Failed to clear roles from project:', error)
      }
    }
  }

  getBuiltinRoles(): Role[] {
    return this.data.roles.filter((r) => r.isBuiltin)
  }

  getCustomRoles(): Role[] {
    return this.data.roles.filter((r) => !r.isBuiltin)
  }

  createCustomRole(
    id: string,
    name: string,
    icon: string,
    iconBg: string,
    systemPrompt: string,
    profile: string,
    skills: string[] = [],
    wikiIds: string[] = [],
    workflowIds: string[] = []
  ): Role | null {
    const existing = this.data.roles.find((r) => r.id === id)
    if (existing) return null

    // Create role directory in app data
    const customRolesDir = getAppDataPath('custom-roles', id)
    if (!existsSync(customRolesDir)) {
      mkdirSync(customRolesDir, { recursive: true })
    }

    // Write system.md and profile.md
    writeFileSync(join(customRolesDir, 'system.md'), systemPrompt, 'utf-8')
    const profileContent = profile.trim() || systemPrompt
    writeFileSync(join(customRolesDir, 'profile.md'), profileContent, 'utf-8')

    const now = Date.now()
    const role: Role = {
      id,
      name,
      icon,
      iconBg,
      promptPath: id,
      isBuiltin: false,
      skills,
      wikiIds,
      workflowIds,
      createdAt: now,
      updatedAt: now
    }

    this.generateRoleIndex(role, customRolesDir)

    this.data.roles.push(role)
    this.saveConfig()
    return role
  }

  deleteCustomRole(roleId: string): boolean {
    const index = this.data.roles.findIndex((r) => r.id === roleId && !r.isBuiltin)
    if (index === -1) return false

    // Remove role directory
    const customRoleDir = getAppDataPath('custom-roles', roleId)
    if (existsSync(customRoleDir)) {
      try {
        rmSync(customRoleDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }

    this.data.roles.splice(index, 1)
    this.saveConfig()
    return true
  }

  updateCustomRole(
    id: string,
    updates: Partial<Pick<Role, 'name' | 'icon' | 'iconBg' | 'skills' | 'wikiIds' | 'workflowIds'>> & { systemPrompt?: string; profile?: string }
  ): Role | null {
    const index = this.data.roles.findIndex((r) => r.id === id && !r.isBuiltin)
    if (index === -1) return null

    const role = this.data.roles[index]
    const customDir = this.getCustomRoleDir(id)

    if (updates.systemPrompt !== undefined) {
      writeFileSync(join(customDir, 'system.md'), updates.systemPrompt, 'utf-8')
    }
    if (updates.profile !== undefined) {
      const profileContent = updates.profile.trim() || (updates.systemPrompt ?? readFileSync(join(customDir, 'system.md'), 'utf-8'))
      writeFileSync(join(customDir, 'profile.md'), profileContent, 'utf-8')
    }

    const updated: Role = {
      ...role,
      ...(updates.name !== undefined && { name: updates.name }),
      ...(updates.icon !== undefined && { icon: updates.icon }),
      ...(updates.iconBg !== undefined && { iconBg: updates.iconBg }),
      ...(updates.skills !== undefined && { skills: updates.skills }),
      ...(updates.wikiIds !== undefined && { wikiIds: updates.wikiIds }),
      ...(updates.workflowIds !== undefined && { workflowIds: updates.workflowIds }),
      updatedAt: Date.now()
    }
    this.data.roles[index] = updated
    this.generateRoleIndex(updated, customDir)
    this.saveConfig()
    return updated
  }

  async exportCustomRole(roleId: string): Promise<string | null> {
    const role = this.getById(roleId)
    if (!role || role.isBuiltin) return null
    const srcDir = this.getCustomRoleDir(roleId)
    if (!existsSync(srcDir)) return null

    const { filePath } = await dialog.showSaveDialog({
      defaultPath: `${roleId}.zip`,
      filters: [{ name: 'ZIP', extensions: ['zip'] }]
    })
    if (!filePath) return null

    const zip = new AdmZip()
    zip.addLocalFolder(srcDir, roleId)
    const meta = {
      id: role.id,
      name: role.name,
      icon: role.icon,
      iconBg: role.iconBg,
      skills: role.skills,
      wikiIds: role.wikiIds,
      workflowIds: role.workflowIds
    }
    zip.addFile(`${roleId}/role.json`, Buffer.from(JSON.stringify(meta, null, 2)))
    zip.writeZip(filePath)
    return filePath
  }

  async importCustomRoleFromZip(): Promise<Role | null> {
    const { filePaths } = await dialog.showOpenDialog({
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
      properties: ['openFile']
    })
    if (!filePaths || filePaths.length === 0) return null

    const zipPath = filePaths[0]
    let zip: AdmZip
    try {
      zip = new AdmZip(zipPath)
    } catch {
      return null
    }

    const entries = zip.getEntries()
    const metaEntry = entries.find((e) => e.entryName.endsWith('role.json'))
    if (!metaEntry) return null

    let meta: any
    try {
      meta = JSON.parse(metaEntry.getData().toString('utf8'))
    } catch {
      return null
    }
    if (!meta.id || !meta.name) return null

    // If id already exists, generate a new id suffix
    let targetId = meta.id as string
    while (this.data.roles.some((r) => r.id === targetId)) {
      targetId = `${meta.id}-import-${Math.random().toString(36).slice(2, 6)}`
    }

    const destDir = this.getCustomRoleDir(targetId)
    if (!existsSync(destDir)) {
      mkdirSync(destDir, { recursive: true })
    }

    const prefix = metaEntry.entryName.replace(/role\.json$/, '')
    for (const entry of entries) {
      if (entry.isDirectory) continue
      const relativePath = entry.entryName.startsWith(prefix) ? entry.entryName.slice(prefix.length) : entry.entryName
      const outPath = join(destDir, relativePath)
      const outDir = join(outPath, '..')
      if (!existsSync(outDir)) {
        mkdirSync(outDir, { recursive: true })
      }
      writeFileSync(outPath, entry.getData())
    }

    const systemPath = join(destDir, 'system.md')
    const profilePath = join(destDir, 'profile.md')
    const systemPrompt = existsSync(systemPath) ? readFileSync(systemPath, 'utf-8') : ''
    const profileContent = existsSync(profilePath) ? readFileSync(profilePath, 'utf-8') : systemPrompt

    const now = Date.now()
    const role: Role = {
      id: targetId,
      name: meta.name as string,
      icon: meta.icon || '🤖',
      iconBg: meta.iconBg,
      promptPath: targetId,
      isBuiltin: false,
      skills: meta.skills || [],
      wikiIds: meta.wikiIds || [],
      workflowIds: meta.workflowIds || [],
      createdAt: now,
      updatedAt: now
    }
    this.generateRoleIndex(role, destDir)
    this.data.roles.push(role)
    this.saveConfig()
    return role
  }

  private getCustomRoleDir(roleId: string): string {
    return getAppDataPath('custom-roles', roleId)
  }

  private generateRoleIndex(role: Role, roleDir: string): void {
    const indexPath = join(roleDir, 'INDEX.md')
    const lines: string[] = []

    lines.push(`# 角色索引：${role.name}\n`)
    lines.push(`- **ID**: ${role.id}`)
    lines.push(`- **名称**: ${role.name}`)
    lines.push(`- **图标**: ${role.icon}`)
    if (role.iconBg) {
      lines.push(`- **卡片背景色**: ${role.iconBg}`)
    }
    lines.push('')

    lines.push('## 提示词文件')
    lines.push('- 系统提示词: system.md')
    lines.push('- 角色档案: profile.md')
    lines.push('')

    if (role.skills && role.skills.length > 0) {
      lines.push('## 依赖技能')
      role.skills.forEach((id) => lines.push(`- ${id}`))
      lines.push('')
      lines.push(`技能部署后位于项目 .baxcode/skills/ 目录，或随角色复制到 .baxcode/roles/${role.id}/skills/。`)
      lines.push('')
    }

    if (role.wikiIds && role.wikiIds.length > 0) {
      lines.push('## 依赖知识库')
      role.wikiIds.forEach((id) => lines.push(`- ${id}`))
      lines.push('')
      lines.push('知识库关联后通过项目 .baxcode/wiki-context.md 只读访问。')
      lines.push('')
    }

    if (role.workflowIds && role.workflowIds.length > 0) {
      lines.push('## 依赖工作流')
      role.workflowIds.forEach((id) => lines.push(`- ${id}`))
      lines.push('')
      lines.push(`工作流复制后位于项目 .baxcode/workflows/ 目录。`)
      lines.push('')
    }

    lines.push('## 使用说明')
    lines.push(`激活本角色后，请先阅读本文件（INDEX.md），了解角色配置和依赖项，然后根据需要读取 system.md 及其他相关文件。`)
    lines.push('')

    writeFileSync(indexPath, lines.join('\n'), 'utf-8')
  }

  openCustomRolesDir(): void {
    const dir = getAppDataPath('custom-roles')
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    shell.openPath(dir)
  }

  // Override getPrompt to also check custom roles directory
  getPromptForAny(roleId: string): string {
    // Try builtin first
    const builtinPath = join(getBuiltinRoleDir(roleId), 'system.md')
    if (existsSync(builtinPath)) {
      try {
        return readFileSync(builtinPath, 'utf-8')
      } catch {
        // ignore
      }
    }

    // Try custom
    const customPath = join(this.getCustomRoleDir(roleId), 'system.md')
    if (existsSync(customPath)) {
      try {
        return readFileSync(customPath, 'utf-8')
      } catch {
        // ignore
      }
    }

    return ''
  }

  getProfileForAny(roleId: string): string {
    // Try builtin first
    const builtinPath = join(getBuiltinRoleDir(roleId), 'profile.md')
    if (existsSync(builtinPath)) {
      try {
        return readFileSync(builtinPath, 'utf-8')
      } catch {
        // ignore
      }
    }

    // Try custom
    const customPath = join(this.getCustomRoleDir(roleId), 'profile.md')
    if (existsSync(customPath)) {
      try {
        return readFileSync(customPath, 'utf-8')
      } catch {
        // ignore
      }
    }

    return ''
  }
}

export const roleService = new RoleService()

export function registerRoleIPC(): void {
  ipcMain.handle('role:getAll', () => {
    return roleService.getAll()
  })

  ipcMain.handle('role:getById', (_, id) => {
    return roleService.getById(id)
  })

  ipcMain.handle('role:getPrompt', (_, roleId) => {
    return roleService.getPrompt(roleId)
  })

  ipcMain.handle('role:getProfile', (_, roleId) => {
    return roleService.getProfile(roleId)
  })

  ipcMain.handle('role:copyToProject', (_, projectDir, roleId) => {
    return roleService.copyRoleToProject(projectDir, roleId)
  })

  ipcMain.handle('role:generateInitPrompt', (_, projectDir, roleId) => {
    return roleService.generateInitPrompt(projectDir, roleId)
  })

  ipcMain.handle('role:writeToFile', (_, projectDir, roleId) => {
    // Legacy compatibility: delegate to copyRoleToProject
    return roleService.copyRoleToProject(projectDir, roleId)
  })

  ipcMain.handle('role:clearFromProject', (_, projectDir) => {
    return roleService.clearRolesFromProject(projectDir)
  })

  ipcMain.handle('role:getBuiltin', () => {
    return roleService.getBuiltinRoles()
  })

  ipcMain.handle('role:getCustom', () => {
    return roleService.getCustomRoles()
  })

  ipcMain.handle('role:createCustom', (_, id, name, icon, iconBg, systemPrompt, profile, skills, wikiIds, workflowIds) => {
    return roleService.createCustomRole(id, name, icon, iconBg, systemPrompt, profile, skills, wikiIds, workflowIds)
  })

  ipcMain.handle('role:updateCustom', (_, id, updates) => {
    return roleService.updateCustomRole(id, updates)
  })

  ipcMain.handle('role:exportCustom', (_, roleId) => {
    return roleService.exportCustomRole(roleId)
  })

  ipcMain.handle('role:importFromZip', () => {
    return roleService.importCustomRoleFromZip()
  })

  ipcMain.handle('role:deleteCustom', (_, roleId) => {
    return roleService.deleteCustomRole(roleId)
  })

  ipcMain.handle('role:getPromptForAny', (_, roleId) => {
    return roleService.getPromptForAny(roleId)
  })

  ipcMain.handle('role:getProfileForAny', (_, roleId) => {
    return roleService.getProfileForAny(roleId)
  })

  ipcMain.handle('role:openDir', () => {
    roleService.openCustomRolesDir()
  })
}
