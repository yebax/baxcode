import { ipcMain, dialog, BrowserWindow, shell } from 'electron'
import { join, basename } from 'path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, unlinkSync } from 'fs'
import { projectService } from './project'
import { getAppDataPath } from './app-config'

export interface WorkflowParam {
  name: string
  type: 'string' | 'number' | 'boolean' | 'directory' | 'file'
  description: string
  required: boolean
  default?: any
}

export interface WorkflowStep {
  id: string
  name: string
  role: string
  tool: string
  skills?: string[]
  prompt: string
  dependsOn?: string[]
  output: string
}

export interface WorkflowOutput {
  name: string
  files: string[]
  format?: 'markdown' | 'html' | 'pdf'
}

export interface Workflow {
  id: string
  name: string
  description: string
  version: string
  params: WorkflowParam[]
  steps: WorkflowStep[]
  output: WorkflowOutput
  script?: string
  isBuiltin?: boolean
  createdAt: number
  updatedAt: number
}

export interface StepExecution {
  stepId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  terminalId?: string
  output?: string
  startedAt?: number
  completedAt?: number
}

export interface WorkflowExecution {
  id: string
  workflowId: string
  params: Record<string, any>
  status: 'pending' | 'running' | 'completed' | 'failed'
  steps: StepExecution[]
  startedAt: number
  completedAt?: number
  outputFiles?: string[]
}

class WorkflowService {
  private workflows: Map<string, Workflow> = new Map()
  private executions: Map<string, WorkflowExecution> = new Map()

  constructor() {
    this.loadDefaultTemplates()
    this.loadWorkflowsFromProject('')
  }

  private loadDefaultTemplates(): void {
    // 代码审查工作流
    this.workflows.set('code-review', {
      id: 'code-review',
      name: '代码审查流程',
      description: '自动化代码审查，生成详细报告',
      version: '1.0.0',
      params: [
        {
          name: 'projectDir',
          type: 'directory',
          description: '项目目录',
          required: true
        },
        {
          name: 'focus',
          type: 'string',
          description: '审查重点（如：安全性、性能、规范）',
          required: false,
          default: '全面审查'
        }
      ],
      steps: [
        {
          id: 'analyze',
          name: '代码分析',
          role: 'java-expert',
          tool: 'claude-code',
          prompt: '分析以下项目的代码结构和技术栈，输出结构分析报告。',
          output: 'analysis-report.md'
        },
        {
          id: 'review',
          name: '代码审查',
          role: 'backend-architect',
          tool: 'claude-code',
          dependsOn: ['analyze'],
          prompt: '基于代码分析报告，进行详细代码审查，重点关注：{{params.focus}}',
          output: 'review-report.md'
        },
        {
          id: 'suggest',
          name: '优化建议',
          role: 'java-expert',
          tool: 'claude-code',
          dependsOn: ['review'],
          prompt: '根据审查报告，生成具体的优化方案和代码示例。',
          output: 'suggestions.md'
        }
      ],
      output: {
        name: '代码审查报告',
        files: ['analysis-report.md', 'review-report.md', 'suggestions.md'],
        format: 'markdown'
      },
      isBuiltin: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    })

    // 功能开发工作流
    this.workflows.set('feature-dev', {
      id: 'feature-dev',
      name: '功能开发流程',
      description: '标准化功能开发，从设计到测试',
      version: '1.0.0',
      params: [
        {
          name: 'projectDir',
          type: 'directory',
          description: '项目目录',
          required: true
        },
        {
          name: 'featureDesc',
          type: 'string',
          description: '功能描述',
          required: true
        }
      ],
      steps: [
        {
          id: 'design',
          name: '方案设计',
          role: 'backend-architect',
          tool: 'claude-code',
          prompt: '为以下功能设计技术方案：{{params.featureDesc}}',
          output: 'design.md'
        },
        {
          id: 'implement',
          name: '代码实现',
          role: 'java-expert',
          tool: 'claude-code',
          dependsOn: ['design'],
          prompt: '根据设计方案实现功能代码。',
          output: 'implementation.md'
        },
        {
          id: 'test',
          name: '测试用例',
          role: 'java-expert',
          tool: 'claude-code',
          dependsOn: ['implement'],
          prompt: '为实现的功能编写测试用例。',
          output: 'tests.md'
        }
      ],
      output: {
        name: '功能开发文档',
        files: ['design.md', 'implementation.md', 'tests.md'],
        format: 'markdown'
      },
      isBuiltin: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    })

    // 重构优化工作流
    this.workflows.set('refactor', {
      id: 'refactor',
      name: '代码重构流程',
      description: '安全重构，降低风险',
      version: '1.0.0',
      params: [
        {
          name: 'projectDir',
          type: 'directory',
          description: '项目目录',
          required: true
        },
        {
          name: 'targetFiles',
          type: 'string',
          description: '目标文件或目录',
          required: true
        }
      ],
      steps: [
        {
          id: 'identify',
          name: '问题识别',
          role: 'backend-architect',
          tool: 'claude-code',
          prompt: '分析以下代码，识别需要重构的问题：{{params.targetFiles}}',
          output: 'issues.md'
        },
        {
          id: 'plan',
          name: '重构方案',
          role: 'backend-architect',
          tool: 'claude-code',
          dependsOn: ['identify'],
          prompt: '为识别出的问题制定重构方案。',
          output: 'refactor-plan.md'
        },
        {
          id: 'execute',
          name: '执行重构',
          role: 'java-expert',
          tool: 'claude-code',
          dependsOn: ['plan'],
          prompt: '根据重构方案执行代码重构。',
          output: 'refactor-result.md'
        },
        {
          id: 'verify',
          name: '验证测试',
          role: 'java-expert',
          tool: 'claude-code',
          dependsOn: ['execute'],
          prompt: '验证重构后的代码，确保功能正常。',
          output: 'verification.md'
        }
      ],
      output: {
        name: '重构报告',
        files: ['issues.md', 'refactor-plan.md', 'refactor-result.md', 'verification.md'],
        format: 'markdown'
      },
      isBuiltin: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    })
  }

  // 获取所有工作流
  getAllWorkflows(): Workflow[] {
    return Array.from(this.workflows.values())
  }

  // 获取单个工作流
  getWorkflow(workflowId: string): Workflow | null {
    return this.workflows.get(workflowId) || null
  }

  // 创建工作流
  createWorkflow(workflow: Omit<Workflow, 'createdAt' | 'updatedAt'>): Workflow {
    const newWorkflow: Workflow = {
      ...workflow,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
    this.workflows.set(newWorkflow.id, newWorkflow)
    this.saveWorkflowToProject('', newWorkflow)
    return newWorkflow
  }

  // 更新工作流
  updateWorkflow(workflowId: string, updates: Partial<Workflow>): Workflow | null {
    const existing = this.workflows.get(workflowId)
    if (!existing) return null

    const updated: Workflow = {
      ...existing,
      ...updates,
      updatedAt: Date.now()
    }
    this.workflows.set(workflowId, updated)
    this.saveWorkflowToProject('', updated)
    return updated
  }

  // 删除工作流
  deleteWorkflow(workflowId: string): boolean {
    const workflowDir = getAppDataPath('workflows')
    const filePath = join(workflowDir, `${workflowId}.json`)
    try {
      if (existsSync(filePath)) unlinkSync(filePath)
    } catch (error) {
      console.error(`Failed to delete workflow file ${filePath}:`, error)
    }
    return this.workflows.delete(workflowId)
  }

  // 导入工作流
  importWorkflow(yamlContent: string): Workflow | null {
    try {
      // 简单的YAML解析（实际应该使用yaml库）
      const workflow = JSON.parse(yamlContent) as Workflow
      workflow.createdAt = Date.now()
      workflow.updatedAt = Date.now()
      this.workflows.set(workflow.id, workflow)
      this.saveWorkflowToProject('', workflow)
      return workflow
    } catch {
      return null
    }
  }

  // 导出工作流
  exportWorkflow(workflowId: string): string | null {
    const workflow = this.workflows.get(workflowId)
    if (!workflow) return null
    return JSON.stringify(workflow, null, 2)
  }

  // 执行工作流
  async executeWorkflow(workflowId: string, params: Record<string, any>): Promise<WorkflowExecution | null> {
    const workflow = this.workflows.get(workflowId)
    if (!workflow) return null

    const execution: WorkflowExecution = {
      id: `exec-${Date.now()}`,
      workflowId,
      params,
      status: 'pending',
      steps: workflow.steps.map(step => ({
        stepId: step.id,
        status: 'pending'
      })),
      startedAt: Date.now(),
      outputFiles: []
    }

    // 生成 JS 工作流脚本到项目目录
    const projectDir = params.projectDir as string
    if (projectDir) {
      const scriptPath = workflow.script
        ? this.writeImportedWorkflowScript(projectDir, workflowId, params)
        : this.writeWorkflowScript(projectDir, workflowId, params)
      if (scriptPath) {
        execution.outputFiles = [scriptPath]
      }
    }

    this.executions.set(execution.id, execution)
    return execution
  }

  // 将工作流脚本复制到项目目录（用于角色绑定的工作流自动部署）
  copyWorkflowToProject(projectDir: string, workflowId: string): string | null {
    const workflow = this.workflows.get(workflowId)
    if (!workflow) return null

    const workflowDir = join(projectDir, '.baxcode', 'workflows')
    if (!existsSync(workflowDir)) mkdirSync(workflowDir, { recursive: true })

    const filePath = join(workflowDir, `${workflowId}.js`)

    if (workflow.script) {
      // Imported custom workflow: copy script as-is
      writeFileSync(filePath, workflow.script, 'utf-8')
    } else {
      // Built-in workflow: generate script
      const script = this.generateWorkflowScript(workflowId, {})
      if (!script) return null
      writeFileSync(filePath, script, 'utf-8')
    }

    return filePath
  }

  // 获取工作流的执行记录
  getExecutionsByWorkflow(workflowId: string): WorkflowExecution[] {
    return Array.from(this.executions.values()).filter(e => e.workflowId === workflowId)
  }

  // 更新步骤状态
  updateStepStatus(executionId: string, stepId: string, status: StepExecution['status'], output?: string): boolean {
    const execution = this.executions.get(executionId)
    if (!execution) return false

    const step = execution.steps.find(s => s.stepId === stepId)
    if (!step) return false

    step.status = status
    if (output) step.output = output
    if (status === 'running') step.startedAt = Date.now()
    if (status === 'completed' || status === 'failed') step.completedAt = Date.now()

    // 检查是否所有步骤都完成
    const allCompleted = execution.steps.every(s => s.status === 'completed' || s.status === 'failed')
    if (allCompleted) {
      execution.status = 'completed'
      execution.completedAt = Date.now()
    }

    return true
  }

  // 生成 Claude Code 风格的 JS 工作流脚本
  generateWorkflowScript(workflowId: string, params: Record<string, any>): string | null {
    const workflow = this.workflows.get(workflowId)
    if (!workflow) return null

    const replaceParams = (text: string): string => {
      return text.replace(/\{\{params\.(\w+)\}\}/g, (_match, key) => {
        const value = params[key]
        if (value === undefined || value === null) return `{{params.${key}}}`
        return String(value)
      })
    }

    const agentCalls = workflow.steps.map((step) => {
      const task = replaceParams(step.prompt)
      const skills = step.skills?.length ? `,\n      skills: ${JSON.stringify(step.skills)}` : ''
      const deps = step.dependsOn?.length ? `,\n      dependsOn: ${JSON.stringify(step.dependsOn)}` : ''
      return `    // ${step.name}
    const ${step.id} = await ctx.agent({
      task: ${JSON.stringify(task)},
      agentType: "general",
      role: ${JSON.stringify(step.role)},
      tool: ${JSON.stringify(step.tool)}${skills}${deps}
    });`
    }).join('\n\n')

    const returns = workflow.steps.map((step) => `      ${step.id}: ${step.id}`).join(',\n')

    return `// BaxCode Workflow Script
// Generated at ${new Date().toISOString()}

module.exports = {
  meta: {
    name: ${JSON.stringify(workflow.name)},
    description: ${JSON.stringify(workflow.description)},
    version: ${JSON.stringify(workflow.version)}
  },

  async run(ctx) {
${agentCalls}

    return {
      output: {
${returns}
      }
    };
  }
};
`
  }

  // 将 JS 工作流脚本写入项目目录，供 AI 工具读取执行
  writeWorkflowScript(projectDir: string, workflowId: string, params: Record<string, any>): string | null {
    const script = this.generateWorkflowScript(workflowId, params)
    if (!script) return null

    const workflowDir = join(projectDir, '.baxcode', 'workflows')
    if (!existsSync(workflowDir)) mkdirSync(workflowDir, { recursive: true })

    const filePath = join(workflowDir, `${workflowId}.js`)
    writeFileSync(filePath, script, 'utf-8')
    return filePath
  }

  // 将导入的 JS 工作流脚本写入项目目录（替换参数占位符）
  writeImportedWorkflowScript(projectDir: string, workflowId: string, params: Record<string, any>): string | null {
    const workflow = this.workflows.get(workflowId)
    if (!workflow || !workflow.script) return null

    const workflowDir = join(projectDir, '.baxcode', 'workflows')
    if (!existsSync(workflowDir)) mkdirSync(workflowDir, { recursive: true })

    const filePath = join(workflowDir, `${workflowId}.js`)
    const script = workflow.script.replace(/\{\{params\.(\w+)\}\}/g, (_match, key) => {
      const value = params[key]
      return value !== undefined ? String(value) : `{{params.${key}}}`
    })
    writeFileSync(filePath, script, 'utf-8')
    return filePath
  }

  // 从单个 JS 脚本导入工作流
  private importWorkflowFromScript(filePath: string): Workflow | null {
    try {
      // Clear require cache to allow re-importing updated files
      delete require.cache[require.resolve(filePath)]
      const mod = require(filePath) as { meta?: { name?: string; description?: string }; run?: Function }
      if (!mod.meta || !mod.run) return null

      const id = basename(filePath, '.js')
      const script = readFileSync(filePath, 'utf-8')
      const workflow: Workflow = {
        id,
        name: mod.meta.name || id,
        description: mod.meta.description || '',
        version: (mod.meta as any).version || '1.0.0',
        params: [],
        steps: [],
        output: { name: '', files: [] },
        script,
        isBuiltin: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      this.workflows.set(id, workflow)
      this.saveWorkflowToProject('', workflow)
      return workflow
    } catch (error) {
      console.error(`Failed to import workflow from ${filePath}:`, error)
      return null
    }
  }

  async selectAndImportWorkflowFromFile(): Promise<Workflow | null> {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '选择工作流脚本 (.js)',
      filters: [{ name: 'JavaScript Workflow', extensions: ['js'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths[0]) return null
    const imported = this.importWorkflowFromScript(result.filePaths[0])
    return imported
  }

  // 保存工作流到用户目录 ~/.baxcode/workflows/
  saveWorkflowToProject(_projectDir: string, workflow: Workflow): void {
    const workflowDir = getAppDataPath('workflows')
    if (!existsSync(workflowDir)) mkdirSync(workflowDir, { recursive: true })

    const filePath = join(workflowDir, `${workflow.id}.json`)
    writeFileSync(filePath, JSON.stringify(workflow, null, 2), 'utf-8')
  }

  // 从用户目录加载工作流 ~/.baxcode/workflows/
  loadWorkflowsFromProject(_projectDir: string): void {
    const workflowDir = getAppDataPath('workflows')
    if (!existsSync(workflowDir)) return

    const files = readdirSync(workflowDir).filter(f => f.endsWith('.json'))
    for (const file of files) {
      try {
        const content = readFileSync(join(workflowDir, file), 'utf-8')
        const workflow = JSON.parse(content) as Workflow
        this.workflows.set(workflow.id, workflow)
      } catch {
        // skip corrupt files
      }
    }
  }
}

export const workflowService = new WorkflowService()

export function registerWorkflowIPC(): void {
  ipcMain.handle('workflow:getAll', () => {
    return workflowService.getAllWorkflows()
  })

  ipcMain.handle('workflow:getById', (_, workflowId) => {
    return workflowService.getWorkflow(workflowId)
  })

  ipcMain.handle('workflow:create', (_, workflow) => {
    return workflowService.createWorkflow(workflow)
  })

  ipcMain.handle('workflow:update', (_, workflowId, updates) => {
    return workflowService.updateWorkflow(workflowId, updates)
  })

  ipcMain.handle('workflow:delete', (_, workflowId) => {
    return workflowService.deleteWorkflow(workflowId)
  })

  ipcMain.handle('workflow:importFromFile', async () => {
    return workflowService.selectAndImportWorkflowFromFile()
  })

  ipcMain.handle('workflow:import', (_, yamlContent) => {
    return workflowService.importWorkflow(yamlContent)
  })

  ipcMain.handle('workflow:export', (_, workflowId) => {
    return workflowService.exportWorkflow(workflowId)
  })

  ipcMain.handle('workflow:execute', (_, workflowId, params) => {
    return workflowService.executeWorkflow(workflowId, params)
  })

  ipcMain.handle('workflow:copyToProject', (_, projectDir, workflowId) => {
    return workflowService.copyWorkflowToProject(projectDir, workflowId)
  })

  ipcMain.handle('workflow:getExecution', (_, executionId) => {
    return workflowService.getExecution(executionId)
  })

  ipcMain.handle('workflow:getExecutionsByWorkflow', (_, workflowId) => {
    return workflowService.getExecutionsByWorkflow(workflowId)
  })

  ipcMain.handle('workflow:updateStepStatus', (_, executionId, stepId, status, output) => {
    return workflowService.updateStepStatus(executionId, stepId, status, output)
  })

  ipcMain.handle('workflow:openDir', () => {
    const dir = getAppDataPath('workflows')
    shell.openPath(dir)
  })
}
