import { app, ipcMain, dialog, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { readFileSync, existsSync, mkdirSync, readdirSync, writeFileSync, copyFileSync, rmSync } from 'fs'
import { getAppDataPath } from './app-config'

export interface Skill {
  id: string
  name: string
  description: string
  tags: string[]
  isBuiltin: boolean
}

interface ParsedFrontmatter {
  name?: string
  description?: string
  tags?: string[]
}

// Role-to-skills mapping
const ROLE_SKILLS: Record<string, string[]> = {
  '代码审查员': ['code-review', 'security-audit', 'error-handling-patterns'],
  '安全工程师': ['security-audit', 'error-handling-patterns', 'docker-containerization'],
  '测试工程师': ['testing-strategy', 'code-review', 'error-handling-patterns'],
  '重构专家': ['refactoring-guide', 'code-review', 'testing-strategy'],
  '架构师': ['api-design', 'documentation-writer', 'error-handling-patterns'],
  'DevOps工程师': ['docker-containerization', 'git-workflow', 'error-handling-patterns'],
  '数据库专家': ['database-optimization', 'error-handling-patterns', 'code-review'],
  '性能优化专家': ['performance-tuning', 'database-optimization', 'code-review'],
  '技术文档工程师': ['documentation-writer', 'git-workflow', 'api-design'],
  '前端体验专家': ['accessibility-audit', 'performance-tuning', 'code-review'],
  'API设计专家': ['api-design', 'error-handling-patterns', 'documentation-writer'],
  '全栈开发专家': ['code-review', 'api-design', 'testing-strategy'],
  'AI-LLM应用开发专家': ['api-design', 'error-handling-patterns', 'docker-containerization'],
  '调试专家': ['error-handling-patterns', 'code-review', 'testing-strategy'],
  '需求分析师': ['documentation-writer', 'api-design', 'git-workflow'],
  '产品经理': ['documentation-writer', 'api-design', 'git-workflow']
}

function getBuiltinSkillsDir(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'skills')
  }
  return join(__dirname, '../../resources/skills')
}

function getCustomSkillsDir(): string {
  const dir = getAppDataPath('custom-skills')
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  return dir
}

function parseFrontmatter(content: string): ParsedFrontmatter {
  const result: ParsedFrontmatter = {}
  const match = content.match(/^---\s*\n([\s\S]*?)\n---/)
  if (!match) return result

  const lines = match[1].split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1 || line.trim().startsWith('#')) {
      i++
      continue
    }

    const key = line.slice(0, colonIdx).trim()
    let value = line.slice(colonIdx + 1).trim()

    if (key === 'name') {
      result.name = stripQuotes(value)
    } else if (key === 'description') {
      // Multi-line block scalar: | or >
      if (value === '|' || value === '>') {
        i++
        const blockLines: string[] = []
        while (i < lines.length && (lines[i].startsWith(' ') || lines[i].startsWith('\t') || lines[i] === '')) {
          blockLines.push(lines[i].replace(/^[ \t]/, ''))
          i++
        }
        result.description = blockLines.join('\n').trim()
        continue
      }
      result.description = stripQuotes(value)
    } else if (key === 'tags') {
      if (!value) {
        // YAML list form
        i++
        const tags: string[] = []
        while (i < lines.length && lines[i].trim().startsWith('- ')) {
          tags.push(stripQuotes(lines[i].trim().slice(2)))
          i++
        }
        result.tags = tags
        continue
      }
      // Inline array: [a, b, c]
      const arrayMatch = value.match(/\[(.*)\]/)
      if (arrayMatch) {
        result.tags = arrayMatch[1]
          .split(',')
          .map((t) => stripQuotes(t.trim()))
          .filter(Boolean)
      }
    }
    i++
  }
  return result
}

function stripQuotes(value: string): string {
  return value.replace(/^['"]|['"]$/g, '')
}

function stripFrontmatter(content: string): string {
  return content.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, '').trim()
}

function getToolSkillDir(projectDir: string, toolType: string, skillId: string): string {
  const toolDirMap: Record<string, string> = {
    'claude-code': '.claude/skills',
    'gemini-cli': '.gemini/skills',
    'qwen-code': '.qwen/skills',
    'codebuddy': '.codebuddy/skills',
    'kimi-cli': '.baxcode/skills',
    'mimo-code': '.mimo/skills',
    'cline': '.cline/skills',
    'opencode': '.opencode/skills',
    'aoe-code': '.aoe/skills'
  }
  const subDir = toolDirMap[toolType] || `.baxcode/skills/${toolType}`
  return join(projectDir, subDir, skillId)
}

function getSkillSourcePath(skillId: string): string {
  if (skillId.startsWith('custom:')) {
    const rawId = skillId.replace(/^custom:/, '')
    return join(getCustomSkillsDir(), rawId, 'SKILL.md')
  }
  return join(getBuiltinSkillsDir(), skillId, 'SKILL.md')
}

function extractTitleFromMarkdown(content: string): string {
  const match = content.match(/^#\s+(.+)$/m)
  return match ? match[1].trim() : ''
}

function extractDescriptionFromMarkdown(content: string): string {
  // Find first non-empty, non-heading line
  const lines = content.split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    return trimmed.slice(0, 200)
  }
  return ''
}

class SkillService {
  scanBuiltinSkills(): Skill[] {
    const skillsDir = getBuiltinSkillsDir()
    if (!existsSync(skillsDir)) return []

    try {
      const entries = readdirSync(skillsDir, { withFileTypes: true })
      const skills: Skill[] = []

      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skillFile = join(skillsDir, entry.name, 'SKILL.md')
        if (!existsSync(skillFile)) continue

        const content = readFileSync(skillFile, 'utf-8')
        const parsed = parseFrontmatter(content)

        skills.push({
          id: entry.name,
          name: parsed.name || entry.name,
          description: parsed.description || '',
          tags: parsed.tags || [],
          isBuiltin: true
        })
      }
      return skills
    } catch (error) {
      console.error('Failed to scan builtin skills:', error)
      return []
    }
  }

  getSkillsForRole(roleId: string): Skill[] {
    let skillIds = ROLE_SKILLS[roleId] || []

    if (skillIds.length === 0) {
      // Check custom roles
      try {
        const rolesPath = join(getAppDataPath(), 'roles.json')
        if (existsSync(rolesPath)) {
          const data = JSON.parse(readFileSync(rolesPath, 'utf-8')) as { roles: any[] }
          const role = data.roles.find((r) => r.id === roleId && !r.isBuiltin)
          if (role && Array.isArray(role.skills)) {
            skillIds = role.skills
          }
        }
      } catch {
        // ignore
      }
    }

    const allSkills = this.getAllSkills()
    return allSkills.filter((s) => skillIds.includes(s.id))
  }

  getSkillContent(skillId: string): string {
    const skillsDir = getBuiltinSkillsDir()
    const skillFile = join(skillsDir, skillId, 'SKILL.md')
    try {
      if (existsSync(skillFile)) {
        return stripFrontmatter(readFileSync(skillFile, 'utf-8'))
      }
    } catch (error) {
      console.error(`Failed to read skill ${skillId}:`, error)
    }
    return ''
  }

  deploySkills(projectDir: string, skillIds: string[], toolType: string): boolean {
    if (!skillIds.length) return true

    // Special case: Codex uses inline AGENTS.md
    if (toolType === 'codex') {
      return this.deployToAgentsMd(projectDir, skillIds)
    }

    for (const skillId of skillIds) {
      const srcFile = getSkillSourcePath(skillId)
      if (!existsSync(srcFile)) {
        console.warn(`Skill file not found: ${srcFile}`)
        continue
      }

      const destDir = getToolSkillDir(projectDir, toolType, skillId)
      try {
        if (!existsSync(destDir)) {
          mkdirSync(destDir, { recursive: true })
        }
        copyFileSync(srcFile, join(destDir, 'SKILL.md'))
      } catch (error) {
        console.error(`Failed to deploy skill ${skillId} for ${toolType}:`, error)
        return false
      }
    }

    return true
  }

  private deployToAgentsMd(projectDir: string, skillIds: string[]): boolean {
    const agentsPath = join(projectDir, 'AGENTS.md')
    const startMarker = '<!-- BAXCODE SKILLS START -->'
    const endMarker = '<!-- BAXCODE SKILLS END -->'

    let existingContent = ''
    try {
      if (existsSync(agentsPath)) {
        existingContent = readFileSync(agentsPath, 'utf-8')
      }
    } catch {
      // ignore
    }

    // Build skills section
    let skillsSection = `${startMarker}\n## Skills\n\n`
    for (const skillId of skillIds) {
      const srcFile = getSkillSourcePath(skillId)
      let content = ''
      try {
        if (existsSync(srcFile)) {
          content = readFileSync(srcFile, 'utf-8')
        }
      } catch {
        // ignore
      }
      if (content) {
        skillsSection += `### ${skillId}\n\n${content}\n\n---\n\n`
      }
    }
    skillsSection += endMarker

    // Replace existing section or append
    const regex = new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`)
    let newContent: string
    if (regex.test(existingContent)) {
      newContent = existingContent.replace(regex, skillsSection)
    } else {
      newContent = existingContent
        ? `${existingContent}\n\n${skillsSection}`
        : skillsSection
    }

    try {
      writeFileSync(agentsPath, newContent, 'utf-8')
      return true
    } catch (error) {
      console.error('Failed to write AGENTS.md:', error)
      return false
    }
  }

  scanCustomSkills(): Skill[] {
    const skillsDir = getCustomSkillsDir()
    if (!existsSync(skillsDir)) return []

    try {
      const entries = readdirSync(skillsDir, { withFileTypes: true })
      const skills: Skill[] = []

      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skillFile = join(skillsDir, entry.name, 'SKILL.md')
        if (!existsSync(skillFile)) continue

        const content = readFileSync(skillFile, 'utf-8')
        const parsed = parseFrontmatter(content)

        skills.push({
          id: `custom:${entry.name}`,
          name: parsed.name || entry.name,
          description: parsed.description || '',
          tags: parsed.tags || [],
          isBuiltin: false
        })
      }
      return skills
    } catch (error) {
      console.error('Failed to scan custom skills:', error)
      return []
    }
  }

  getAllSkills(): Skill[] {
    return [...this.scanBuiltinSkills(), ...this.scanCustomSkills()]
  }

  private generateSkillId(name?: string): string {
    if (!name) return ''
    return name
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
  }

  importSkillFromContent(rawContent: string, skillId?: string): Skill | null {
    // Parse frontmatter from SKILL.md content
    const parsed = parseFrontmatter(rawContent)
    // Extract body content (after frontmatter)
    const bodyMatch = rawContent.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, '')
    const body = bodyMatch || rawContent

    const hasFrontmatter = rawContent.trimStart().startsWith('---')

    // If LLM-generated content lacks frontmatter, infer metadata from markdown
    const inferredName = hasFrontmatter ? '' : extractTitleFromMarkdown(body)
    const inferredDescription = hasFrontmatter ? '' : extractDescriptionFromMarkdown(body)

    const id = skillId || this.generateSkillId(parsed.name || inferredName) || `imported-${Date.now()}`
    const name = parsed.name || inferredName || id
    const description = parsed.description || inferredDescription
    const tags = parsed.tags || []

    return this.createCustomSkill(id, name, description, tags, body)
  }

  async importSkillFromZip(zipPath: string): Promise<Skill[]> {
    const extract = (await import('extract-zip')).default
    const skillsDir = getCustomSkillsDir()
    const tempDir = join(skillsDir, `_import_${Date.now()}`)

    try {
      // Extract zip to temp directory
      mkdirSync(tempDir, { recursive: true })
      await extract(zipPath, { dir: tempDir })

      const imported: Skill[] = []

      // Case 1: SKILL.md at root level
      if (existsSync(join(tempDir, 'SKILL.md'))) {
        const content = readFileSync(join(tempDir, 'SKILL.md'), 'utf-8')
        const skill = this.importSkillFromContent(content)
        if (skill) imported.push(skill)
      }

      // Case 2: Directories containing SKILL.md
      const entries = readdirSync(tempDir, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skillFile = join(tempDir, entry.name, 'SKILL.md')
        if (existsSync(skillFile)) {
          const content = readFileSync(skillFile, 'utf-8')
          const skill = this.importSkillFromContent(content, entry.name)
          if (skill) imported.push(skill)
        }
      }

      return imported
    } catch (error) {
      console.error('Failed to import skills from zip:', error)
      return []
    } finally {
      // Clean up temp directory
      try {
        if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true })
      } catch {}
    }
  }

  async selectAndImportZip(): Promise<Skill[] | null> {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    if (!win) return null

    const result = await dialog.showOpenDialog(win, {
      title: '选择技能包 (.zip)',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
      properties: ['openFile']
    })

    if (result.canceled || !result.filePaths[0]) return null

    return this.importSkillFromZip(result.filePaths[0])
  }

  async selectAndImportFile(): Promise<Skill | null> {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    if (!win) return null

    const result = await dialog.showOpenDialog(win, {
      title: '选择 SKILL.md 文件',
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: 'Text', extensions: ['txt'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      properties: ['openFile']
    })

    if (result.canceled || !result.filePaths[0]) return null

    try {
      const content = readFileSync(result.filePaths[0], 'utf-8')
      return this.importSkillFromContent(content)
    } catch (error) {
      console.error('Failed to read skill file:', error)
      return null
    }
  }

  importSkillsFromDirectory(dirPath: string): Skill[] {
    const imported: Skill[] = []

    // Case 1: SKILL.md at the selected directory root
    const rootSkillFile = join(dirPath, 'SKILL.md')
    if (existsSync(rootSkillFile)) {
      const content = readFileSync(rootSkillFile, 'utf-8')
      const skill = this.importSkillFromContent(content)
      if (skill) imported.push(skill)
    }

    // Case 2: Subdirectories containing SKILL.md
    try {
      const entries = readdirSync(dirPath, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skillFile = join(dirPath, entry.name, 'SKILL.md')
        if (existsSync(skillFile)) {
          const content = readFileSync(skillFile, 'utf-8')
          const skill = this.importSkillFromContent(content, entry.name)
          if (skill) imported.push(skill)
        }
      }
    } catch (error) {
      console.error('Failed to scan directory for skills:', error)
    }

    return imported
  }

  async selectAndImportDirectory(): Promise<Skill[] | null> {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    if (!win) return null

    const result = await dialog.showOpenDialog(win, {
      title: '选择技能目录',
      properties: ['openDirectory']
    })

    if (result.canceled || !result.filePaths[0]) return null

    return this.importSkillsFromDirectory(result.filePaths[0])
  }

  createCustomSkill(id: string, name: string, description: string, tags: string[], content: string): Skill | null {
    const skillsDir = getCustomSkillsDir()
    const skillDir = join(skillsDir, id)

    if (existsSync(skillDir)) {
      console.warn(`Custom skill already exists: ${id}`)
      return null
    }

    try {
      mkdirSync(skillDir, { recursive: true })

      const frontmatter = `---\nname: ${name}\ndescription: ${description}\ntags: [${tags.map((t) => `"${t}"`).join(', ')}]\n---\n\n`
      const fullContent = frontmatter + content
      writeFileSync(join(skillDir, 'SKILL.md'), fullContent, 'utf-8')

      return {
        id: `custom:${id}`,
        name,
        description,
        tags,
        isBuiltin: false
      }
    } catch (error) {
      console.error('Failed to create custom skill:', error)
      return null
    }
  }

  deleteCustomSkill(skillId: string): boolean {
    // Strip custom: prefix
    const rawId = skillId.replace(/^custom:/, '')
    const skillsDir = getCustomSkillsDir()
    const skillDir = join(skillsDir, rawId)

    if (!existsSync(skillDir)) return false

    try {
      rmSync(skillDir, { recursive: true, force: true })
      return true
    } catch (error) {
      console.error('Failed to delete custom skill:', error)
      return false
    }
  }

  getCustomSkillContent(skillId: string): string {
    const rawId = skillId.replace(/^custom:/, '')
    const skillsDir = getCustomSkillsDir()
    const skillFile = join(skillsDir, rawId, 'SKILL.md')
    try {
      if (existsSync(skillFile)) {
        return stripFrontmatter(readFileSync(skillFile, 'utf-8'))
      }
    } catch (error) {
      console.error(`Failed to read custom skill ${skillId}:`, error)
    }
    return ''
  }
}

export const skillService = new SkillService()

export function registerSkillIPC(): void {
  ipcMain.handle('skill:getAll', () => {
    return skillService.getAllSkills()
  })

  ipcMain.handle('skill:getBuiltin', () => {
    return skillService.scanBuiltinSkills()
  })

  ipcMain.handle('skill:getCustom', () => {
    return skillService.scanCustomSkills()
  })

  ipcMain.handle('skill:getForRole', (_, roleId) => {
    return skillService.getSkillsForRole(roleId)
  })

  ipcMain.handle('skill:getContent', (_, skillId) => {
    if (skillId.startsWith('custom:')) {
      return skillService.getCustomSkillContent(skillId)
    }
    return skillService.getSkillContent(skillId)
  })

  ipcMain.handle('skill:deploy', (_, projectDir, skillIds, toolType) => {
    return skillService.deploySkills(projectDir, skillIds, toolType)
  })

  ipcMain.handle('skill:createCustom', (_, id, name, description, tags, content) => {
    return skillService.createCustomSkill(id, name, description, tags, content)
  })

  ipcMain.handle('skill:deleteCustom', (_, skillId) => {
    return skillService.deleteCustomSkill(skillId)
  })

  ipcMain.handle('skill:importFromContent', (_, content, skillId) => {
    return skillService.importSkillFromContent(content, skillId)
  })

  ipcMain.handle('skill:importFromFile', async () => {
    return skillService.selectAndImportFile()
  })

  ipcMain.handle('skill:importFromZip', async () => {
    return skillService.selectAndImportZip()
  })

  ipcMain.handle('skill:importFromDir', async () => {
    return skillService.selectAndImportDirectory()
  })

  ipcMain.handle('skill:openDir', () => {
    const dir = getCustomSkillsDir()
    shell.openPath(dir)
  })

  ipcMain.handle('skill:openSkillDir', (_, skillId: string) => {
    if (skillId.startsWith('custom:')) {
      const rawId = skillId.replace(/^custom:/, '')
      const dir = join(getCustomSkillsDir(), rawId)
      if (existsSync(dir)) shell.openPath(dir)
    } else {
      const dir = join(getBuiltinSkillsDir(), skillId)
      if (existsSync(dir)) shell.openPath(dir)
    }
  })
}
