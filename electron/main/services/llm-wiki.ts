import { ipcMain, dialog, app, shell } from 'electron'
import { join, basename } from 'path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, unlinkSync, statSync, cpSync, rmSync } from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { getAppDataPath } from './app-config'

export interface WikiDocument {
  id: string
  title: string
  summary: string
  markdownPath: string
  addedAt: string
}

export interface WikiKnowledgeBase {
  id: string
  name: string
  description: string
  path: string
  createdAt: string
  updatedAt: string
  docCount: number
  knowledgePointCount: number
  documents: WikiDocument[]
}

export interface WikiProjectLink {
  wikiId: string
  wikiName: string
  wikiPath: string
  linkedAt: string
  accessMode: 'read-only'
}

class LlmWikiService {
  private wikiHome: string

  constructor() {
    this.wikiHome = getAppDataPath('llm_wiki')
    if (!existsSync(this.wikiHome)) {
      mkdirSync(this.wikiHome, { recursive: true })
    }
    console.log('[LlmWikiService] Wiki home:', this.wikiHome)
  }

  // 获取所有知识库
  getAllWikis(): WikiKnowledgeBase[] {
    const wikis: WikiKnowledgeBase[] = []
    if (!existsSync(this.wikiHome)) return wikis

    const dirs = readdirSync(this.wikiHome)
    for (const dir of dirs) {
      const wikiDir = join(this.wikiHome, dir)
      if (!statSync(wikiDir).isDirectory()) continue
      const metaPath = join(wikiDir, 'kb_meta.json')
      if (!existsSync(metaPath)) continue
      try {
        const meta = JSON.parse(readFileSync(metaPath, 'utf-8'))
        wikis.push(meta as WikiKnowledgeBase)
      } catch {
        // skip corrupt
      }
    }
    return wikis
  }

  // 获取单个知识库
  getWiki(wikiId: string): WikiKnowledgeBase | null {
    const metaPath = join(this.wikiHome, wikiId, 'kb_meta.json')
    if (!existsSync(metaPath)) return null
    try {
      return JSON.parse(readFileSync(metaPath, 'utf-8')) as WikiKnowledgeBase
    } catch {
      return null
    }
  }

  // 创建空知识库
  createWiki(name: string, description?: string): WikiKnowledgeBase {
    const id = uuidv4().substring(0, 12)
    const wikiDir = join(this.wikiHome, id)
    mkdirSync(wikiDir, { recursive: true })
    mkdirSync(join(wikiDir, 'source'), { recursive: true })
    mkdirSync(join(wikiDir, 'markdown'), { recursive: true })
    mkdirSync(join(wikiDir, 'wiki'), { recursive: true })

    const now = new Date().toISOString()
    const wiki: WikiKnowledgeBase = {
      id,
      name,
      description: description || '',
      path: wikiDir,
      createdAt: now,
      updatedAt: now,
      docCount: 0,
      knowledgePointCount: 0,
      documents: []
    }

    writeFileSync(join(wikiDir, 'kb_meta.json'), JSON.stringify(wiki, null, 2))
    this.generateIndexMd(wiki)
    this.generateOverviewMd(wiki)

    return wiki
  }

  // 导入已有知识库目录
  importWiki(sourceDir: string): WikiKnowledgeBase | null {
    if (!existsSync(sourceDir)) return null

    const id = uuidv4().substring(0, 12)
    const destDir = join(this.wikiHome, id)

    try {
      cpSync(sourceDir, destDir, { recursive: true })
    } catch {
      return null
    }

    // 尝试读取已有的 kb_meta.json
    const existingMetaPath = join(destDir, 'kb_meta.json')
    let wiki: WikiKnowledgeBase

    if (existsSync(existingMetaPath)) {
      try {
        const existing = JSON.parse(readFileSync(existingMetaPath, 'utf-8'))
        wiki = {
          ...existing,
          id,
          path: destDir,
          updatedAt: new Date().toISOString()
        }
      } catch {
        wiki = this.createWikiFromDir(id, destDir, basename(sourceDir))
      }
    } else {
      wiki = this.createWikiFromDir(id, destDir, basename(sourceDir))
    }

    // 扫描文档
    wiki.documents = this.scanDocuments(destDir)
    wiki.docCount = wiki.documents.length

    writeFileSync(join(destDir, 'kb_meta.json'), JSON.stringify(wiki, null, 2))
    this.generateIndexMd(wiki)

    return wiki
  }

  private createWikiFromDir(id: string, dir: string, name: string): WikiKnowledgeBase {
    const now = new Date().toISOString()
    // 尝试从 overview.md 获取名称和描述
    const overviewPath = join(dir, 'overview.md')
    let wikiName = name
    let wikiDesc = ''
    if (existsSync(overviewPath)) {
      try {
        const content = readFileSync(overviewPath, 'utf-8')
        const lines = content.split('\n').filter(l => l.trim())
        // 第一行标题: # 名称 — 知识领域总览
        const firstLine = lines[0] || ''
        const titleMatch = firstLine.match(/^#\s+(.+?)(?:\s*[—–-]\s*知识领域总览)?$/)
        if (titleMatch) {
          wikiName = titleMatch[1].trim()
        }
        // 后续非空非分隔线行作为描述
        const descLines = lines.slice(1).filter(l => l.trim() && !l.startsWith('---') && !l.startsWith('*由'))
        wikiDesc = descLines.join(' ').trim().substring(0, 500)
      } catch { /* ignore */ }
    }
    return {
      id,
      name: wikiName,
      description: wikiDesc,
      path: dir,
      createdAt: now,
      updatedAt: now,
      docCount: 0,
      knowledgePointCount: 0,
      documents: []
    }
  }

  // 扫描目录中的文档
  private scanDocuments(wikiDir: string): WikiDocument[] {
    const documents: WikiDocument[] = []

    // 扫描 markdown/ 目录
    const mdDir = join(wikiDir, 'markdown')
    if (existsSync(mdDir)) {
      const files = readdirSync(mdDir).filter(f => f.endsWith('.md'))
      for (const file of files) {
        const filePath = join(mdDir, file)
        const summary = this.extractSummary(filePath)
        documents.push({
          id: `doc_${file.replace('.md', '')}`,
          title: file.replace('.md', ''),
          summary,
          markdownPath: `markdown/${file}`,
          addedAt: new Date().toISOString()
        })
      }
    }

    // 扫描 wiki/documents/ 目录
    const wikiDocsDir = join(wikiDir, 'wiki', 'documents')
    if (existsSync(wikiDocsDir)) {
      const dirs = readdirSync(wikiDocsDir)
      for (const dir of dirs) {
        const docDir = join(wikiDocsDir, dir)
        if (!statSync(docDir).isDirectory()) continue
        const summaryPath = join(docDir, 'summary.md')
        if (existsSync(summaryPath)) {
          documents.push({
            id: dir,
            title: dir.replace(/^doc_/, ''),
            summary: this.extractSummary(summaryPath),
            markdownPath: `wiki/documents/${dir}/summary.md`,
            addedAt: new Date().toISOString()
          })
        }
      }
    }

    // 扫描 source/ 目录中的文件列表
    const sourceDir = join(wikiDir, 'source')
    if (existsSync(sourceDir) && documents.length === 0) {
      const files = readdirSync(sourceDir)
      for (const file of files) {
        documents.push({
          id: `src_${file}`,
          title: file,
          summary: '',
          markdownPath: `source/${file}`,
          addedAt: new Date().toISOString()
        })
      }
    }

    return documents
  }

  private extractSummary(filePath: string): string {
    try {
      const content = readFileSync(filePath, 'utf-8')
      // 取前 200 字符作为摘要
      const lines = content.split('\n').filter(l => l.trim() && !l.startsWith('#'))
      return lines.slice(0, 3).join(' ').substring(0, 200)
    } catch {
      return ''
    }
  }

  // 添加文档到知识库
  addDocument(wikiId: string, filePath: string): WikiDocument | null {
    const wiki = this.getWiki(wikiId)
    if (!wiki) return null

    if (!existsSync(filePath)) return null

    const fileName = basename(filePath)
    const destDir = join(this.wikiHome, wikiId, 'source')
    if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })

    const destPath = join(destDir, fileName)
    cpSync(filePath, destPath)

    const doc: WikiDocument = {
      id: `src_${fileName}`,
      title: fileName,
      summary: '',
      markdownPath: `source/${fileName}`,
      addedAt: new Date().toISOString()
    }

    wiki.documents.push(doc)
    wiki.docCount = wiki.documents.length
    wiki.updatedAt = new Date().toISOString()
    writeFileSync(join(this.wikiHome, wikiId, 'kb_meta.json'), JSON.stringify(wiki, null, 2))
    this.generateIndexMd(wiki)

    return doc
  }

  // 删除文档
  removeDocument(wikiId: string, docId: string): boolean {
    const wiki = this.getWiki(wikiId)
    if (!wiki) return false

    const docIndex = wiki.documents.findIndex(d => d.id === docId)
    if (docIndex === -1) return false

    const doc = wiki.documents[docIndex]
    // 删除文件
    const filePath = join(this.wikiHome, wikiId, doc.markdownPath)
    if (existsSync(filePath)) {
      try { unlinkSync(filePath) } catch { /* ignore */ }
    }

    wiki.documents.splice(docIndex, 1)
    wiki.docCount = wiki.documents.length
    wiki.updatedAt = new Date().toISOString()
    writeFileSync(join(this.wikiHome, wikiId, 'kb_meta.json'), JSON.stringify(wiki, null, 2))
    this.generateIndexMd(wiki)

    return true
  }

  // 获取文档列表
  getDocuments(wikiId: string): WikiDocument[] {
    const wiki = this.getWiki(wikiId)
    return wiki ? wiki.documents : []
  }

  // 更新知识库
  updateWiki(wikiId: string, updates: Partial<WikiKnowledgeBase>): WikiKnowledgeBase | null {
    const wiki = this.getWiki(wikiId)
    if (!wiki) return null

    const updated = { ...wiki, ...updates, updatedAt: new Date().toISOString() }
    writeFileSync(join(this.wikiHome, wikiId, 'kb_meta.json'), JSON.stringify(updated, null, 2))
    return updated
  }

  // 打开知识库目录
  openWikiDir(wikiId?: string): void {
    const dir = wikiId ? join(this.wikiHome, wikiId) : this.wikiHome
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    shell.openPath(dir)
  }

  // 删除知识库
  removeWiki(wikiId: string): boolean {
    const wikiDir = join(this.wikiHome, wikiId)
    if (!existsSync(wikiDir)) return false
    try {
      rmSync(wikiDir, { recursive: true, force: true })
      return true
    } catch {
      return false
    }
  }

  // 关联知识库到项目
  linkToProject(wikiId: string, projectId: string, projectDir: string): boolean {
    const wiki = this.getWiki(wikiId)
    if (!wiki) return false

    const baxcodeDir = join(projectDir, '.baxcode')
    if (!existsSync(baxcodeDir)) mkdirSync(baxcodeDir, { recursive: true })

    const refsPath = join(baxcodeDir, 'wiki-refs.json')
    let refs: { links: WikiProjectLink[] } = { links: [] }

    if (existsSync(refsPath)) {
      try {
        refs = JSON.parse(readFileSync(refsPath, 'utf-8'))
      } catch { /* ignore */ }
    }

    // 检查是否已关联
    if (refs.links.some(l => l.wikiId === wikiId)) return true

    const link: WikiProjectLink = {
      wikiId,
      wikiName: wiki.name,
      wikiPath: wiki.path,
      linkedAt: new Date().toISOString(),
      accessMode: 'read-only'
    }
    refs.links.push(link)
    writeFileSync(refsPath, JSON.stringify(refs, null, 2))

    // 生成 .wiki-context.md
    this.generateWikiContext(projectDir, refs.links)

    return true
  }

  // 取消关联
  unlinkFromProject(wikiId: string, projectId: string, projectDir: string): boolean {
    const refsPath = join(projectDir, '.baxcode', 'wiki-refs.json')
    if (!existsSync(refsPath)) return false

    try {
      const refs: { links: WikiProjectLink[] } = JSON.parse(readFileSync(refsPath, 'utf-8'))
      refs.links = refs.links.filter(l => l.wikiId !== wikiId)
      writeFileSync(refsPath, JSON.stringify(refs, null, 2))
      this.generateWikiContext(projectDir, refs.links)
      return true
    } catch {
      return false
    }
  }

  // 获取项目关联的知识库
  getProjectLinks(projectDir: string): WikiProjectLink[] {
    const refsPath = join(projectDir, '.baxcode', 'wiki-refs.json')
    if (!existsSync(refsPath)) return []
    try {
      const refs: { links: WikiProjectLink[] } = JSON.parse(readFileSync(refsPath, 'utf-8'))
      return refs.links || []
    } catch {
      return []
    }
  }

  // 生成 .wiki-context.md
  private generateWikiContext(projectDir: string, links: WikiProjectLink[]): void {
    if (links.length === 0) {
      // 没有关联时删除文件
      const ctxPath = join(projectDir, '.baxcode', 'wiki-context.md')
      if (existsSync(ctxPath)) unlinkSync(ctxPath)
      return
    }

    let content = `# 项目知识库参考\n\n> 以下知识库为只读参考，请勿尝试修改知识库中的任何文件。\n\n`

    for (const link of links) {
      const wiki = this.getWiki(link.wikiId)
      content += `## ${link.wikiName}\n`
      content += `- 路径: ${link.wikiPath}\n`
      content += `- 关联时间: ${link.linkedAt}\n`
      content += `- 访问模式: 只读\n`

      if (wiki) {
        content += `- 文档数量: ${wiki.docCount}\n`
        if (wiki.description) {
          content += `- 描述: ${wiki.description}\n`
        }
        if (wiki.documents.length > 0) {
          content += `\n### 文档列表\n`
          for (const doc of wiki.documents) {
            content += `- ${doc.title}`
            if (doc.summary) content += `: ${doc.summary}`
            content += `\n`
          }
        }
      }
      content += `\n`
    }

    const ctxPath = join(projectDir, '.baxcode', 'wiki-context.md')
    writeFileSync(ctxPath, content)
  }

  // 生成 INDEX.md
  private generateIndexMd(wiki: WikiKnowledgeBase): void {
    let content = `# 知识库 — ${wiki.name}\n\n`
    if (wiki.description) {
      content += `${wiki.description}\n\n`
    }
    content += `## 文档索引\n\n`

    if (wiki.documents.length === 0) {
      content += `*暂无文档*\n`
    } else {
      for (let i = 0; i < wiki.documents.length; i++) {
        const doc = wiki.documents[i]
        content += `${i + 1}. **${doc.title}**`
        if (doc.summary) content += ` — ${doc.summary}`
        content += `\n`
      }
    }

    content += `\n---\n\n*共 ${wiki.documents.length} 个文档*\n`
    writeFileSync(join(wiki.path, 'INDEX.md'), content)
  }

  // 生成 overview.md
  private generateOverviewMd(wiki: WikiKnowledgeBase): void {
    const content = `# ${wiki.name} — 知识领域总览\n\n${wiki.description || '暂无概述'}\n\n---\n\n*由 BaxCode 自动生成*\n`
    writeFileSync(join(wiki.path, 'overview.md'), content)
  }
}

export const llmWikiService = new LlmWikiService()

export function registerLlmWikiIPC(): void {
  ipcMain.handle('llmWiki:getAll', () => {
    return llmWikiService.getAllWikis()
  })

  ipcMain.handle('llmWiki:getById', (_, wikiId) => {
    return llmWikiService.getWiki(wikiId)
  })

  ipcMain.handle('llmWiki:create', (_, name, description) => {
    return llmWikiService.createWiki(name, description)
  })

  ipcMain.handle('llmWiki:import', async (_, sourceDir?: string) => {
    if (!sourceDir) {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory'],
        title: '选择知识库目录'
      })
      if (result.canceled || !result.filePaths[0]) return null
      sourceDir = result.filePaths[0]
    }
    return llmWikiService.importWiki(sourceDir)
  })

  ipcMain.handle('llmWiki:update', (_, wikiId, updates) => {
    return llmWikiService.updateWiki(wikiId, updates)
  })

  ipcMain.handle('llmWiki:remove', (_, wikiId) => {
    return llmWikiService.removeWiki(wikiId)
  })

  ipcMain.handle('llmWiki:linkToProject', (_, wikiId, projectId, projectDir) => {
    return llmWikiService.linkToProject(wikiId, projectId, projectDir)
  })

  ipcMain.handle('llmWiki:unlinkFromProject', (_, wikiId, projectId, projectDir) => {
    return llmWikiService.unlinkFromProject(wikiId, projectId, projectDir)
  })

  ipcMain.handle('llmWiki:getProjectLinks', (_, projectDir) => {
    return llmWikiService.getProjectLinks(projectDir)
  })

  ipcMain.handle('llmWiki:addDocument', async (_, wikiId) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      title: '选择文档文件',
      filters: [
        { name: '文档', extensions: ['md', 'txt', 'pdf', 'doc', 'docx'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null

    const docs = []
    for (const filePath of result.filePaths) {
      const doc = llmWikiService.addDocument(wikiId, filePath)
      if (doc) docs.push(doc)
    }
    return docs
  })

  ipcMain.handle('llmWiki:removeDocument', (_, wikiId, docId) => {
    return llmWikiService.removeDocument(wikiId, docId)
  })

  ipcMain.handle('llmWiki:getDocuments', (_, wikiId) => {
    return llmWikiService.getDocuments(wikiId)
  })

  ipcMain.handle('llmWiki:openDir', (_, wikiId?) => {
    llmWikiService.openWikiDir(wikiId)
  })
}
