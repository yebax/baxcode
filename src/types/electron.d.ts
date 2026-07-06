interface BackendConfig {
  id: string
  name: string
  provider?: string  // 供应商类型：mimo, deepseek, kimi, openai, anthropic, custom 等
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string
  defaultModel: string
  isActive: boolean
  createdAt: number
  updatedAt: number
}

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

interface Role {
  id: string
  name: string
  icon: string
  promptPath: string
  isBuiltin: boolean
  nameKey?: string
  hidden?: boolean
  createdAt: number
  updatedAt: number
}

interface Skill {
  id: string
  name: string
  description: string
  tags: string[]
  isBuiltin: boolean
}

type ToolPermission = 'auto' | 'review' | 'readonly'

interface TerminalOptions {
  id: string
  toolType: string
  projectId: string
  cwd?: string
  env?: Record<string, string>
  continueSession?: boolean
  shellType?: string
  cols?: number
  rows?: number
  permission?: ToolPermission
}

interface TeamMember {
  roleId: string
  roleName: string
  icon: string
  skills: string[]
  terminalId?: string
  agentMdPath?: string
  status: 'pending' | 'active' | 'idle' | 'error'
}

interface AgentTeamConfig {
  id: string
  projectId: string
  name: string
  description: string
  mode: 'multi-terminal' | 'claude-agents'
  toolType: string
  members: TeamMember[]
  status: 'configuring' | 'starting' | 'running' | 'stopped'
  createdAt: number
  updatedAt: number
}

interface HermesStatus {
  installed: boolean
  version: string | null
  configExists: boolean
  projectCount: number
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

interface ActivityRecord {
  timestamp: number
  type: 'create' | 'edit' | 'test' | 'deploy' | 'commit' | 'chat'
  description: string
  projectId: string
}

interface WikiDocument {
  id: string
  title: string
  summary: string
  markdownPath: string
  addedAt: string
}

interface WikiKnowledgeBase {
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

interface WikiProjectLink {
  wikiId: string
  wikiName: string
  wikiPath: string
  linkedAt: string
  accessMode: 'read-only'
}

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

interface WorkflowParam {
  name: string
  type: 'string' | 'number' | 'boolean' | 'directory' | 'file'
  description: string
  required: boolean
  default?: any
}

interface WorkflowStep {
  id: string
  name: string
  role: string
  tool: string
  skills?: string[]
  prompt: string
  dependsOn?: string[]
  output: string
}

interface WorkflowOutput {
  name: string
  files: string[]
  format?: 'markdown' | 'html' | 'pdf'
}

interface Workflow {
  id: string
  name: string
  description: string
  version: string
  params: WorkflowParam[]
  steps: WorkflowStep[]
  output: WorkflowOutput
  createdAt: number
  updatedAt: number
}

interface StepExecution {
  stepId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  terminalId?: string
  output?: string
  startedAt?: number
  completedAt?: number
}

interface WorkflowExecution {
  id: string
  workflowId: string
  params: Record<string, any>
  status: 'pending' | 'running' | 'completed' | 'failed'
  steps: StepExecution[]
  startedAt: number
  completedAt?: number
  outputFiles?: string[]
}

interface ProjectInfo {
  id: string
  name: string
  codeDir: string
  techStack?: string
  createdAt: number
}

interface CLITool {
  name: string
  packageName: string
  command: string
  winCommand: string
  linuxCommand: string
  macCommand: string
}

interface ElectronAPI {
  clipboard: {
    writeText: (text: string) => void
    readText: () => string
  }

  shell: {
    openExternal: (url: string) => Promise<void>
  }

  app: {
    onBeforeClose: (callback: (reply: (canClose: boolean) => void) => void) => () => void
    getLogsPath: () => Promise<string>
    openLogs: () => Promise<boolean>
  }

  backend: {
    getAll: () => Promise<BackendConfig[]>
    getActive: () => Promise<BackendConfig | null>
    add: (config: Omit<BackendConfig, 'id' | 'createdAt' | 'updatedAt'>) => Promise<BackendConfig>
    update: (id: string, config: Partial<BackendConfig>) => Promise<BackendConfig | null>
    delete: (id: string) => Promise<boolean>
    setActive: (id: string) => Promise<boolean>
    setToolActive: (toolName: string, backendId: string | null) => Promise<boolean>
    getToolActive: (toolName: string) => Promise<BackendConfig | null>
    getToolBackendMap: () => Promise<Record<string, string>>
    testConnection: (id: string) => Promise<{ success: boolean; error?: string; detail?: string }>
  }

  terminal: {
    create: (options: TerminalOptions) => Promise<boolean>
    write: (id: string, data: string) => Promise<boolean>
    resize: (id: string, cols: number, rows: number) => Promise<boolean>
    kill: (id: string) => Promise<boolean>
    setDevMode: (enabled: boolean) => void
    onData: (callback: (id: string, data: string) => void) => void
    onExit: (callback: (id: string, code: number) => void) => void
  }

  menu: {
    execute: (terminalId: string, command: string) => Promise<boolean>
  }

  cliTools: {
    getAll: () => Promise<CLITool[]>
    getPath: (toolName: string) => Promise<string | null>
    isInstalled: (toolName: string) => Promise<boolean>
  }

  toolsConfig: {
    getEnabled: () => Promise<string[]>
    getAll: () => Promise<Record<string, { enabled: boolean; permission: ToolPermission }>>
    getPath: () => Promise<string>
    getPermissions: () => Promise<Record<string, ToolPermission>>
  }

  project: {
    getAll: () => Promise<Project[]>
    getActive: () => Promise<Project | null>
    create: (config: Omit<Project, 'id' | 'sharedDir' | 'createdAt' | 'updatedAt'>) => Promise<Project>
    update: (id: string, config: Partial<Project>) => Promise<Project | null>
    delete: (id: string, deleteSharedDir?: boolean) => Promise<boolean>
    setActive: (id: string) => Promise<boolean>
    selectDirectory: () => Promise<string | null>
    openInExplorer: (path: string) => Promise<void>
    openInVSCode: (path: string) => Promise<void>
    getLastModified: (dirPath: string) => Promise<number>
    getSize: (dirPath: string) => Promise<number>
  }

  role: {
    getAll: () => Promise<Role[]>
    getById: (id: string) => Promise<Role | null>
    getBuiltin: () => Promise<Role[]>
    getCustom: () => Promise<Role[]>
    getPrompt: (roleId: string) => Promise<string>
    getProfile: (roleId: string) => Promise<string>
    getPromptForAny: (roleId: string) => Promise<string>
    getProfileForAny: (roleId: string) => Promise<string>
    copyToProject: (projectDir: string, roleId: string) => Promise<boolean>
    generateInitPrompt: (projectDir: string, roleId: string) => Promise<string>
    writeToFile: (projectDir: string, roleId: string) => Promise<boolean>
    clearFromProject: (projectDir: string) => Promise<void>
    createCustom: (id: string, name: string, icon: string, iconBg: string, systemPrompt: string, profile: string, skills?: string[], wikiIds?: string[], workflowIds?: string[]) => Promise<Role | null>
    updateCustom: (id: string, updates: Partial<Pick<Role, 'name' | 'icon' | 'iconBg' | 'skills' | 'wikiIds' | 'workflowIds'>> & { systemPrompt?: string; profile?: string }) => Promise<Role | null>
    exportCustom: (roleId: string) => Promise<string | null>
    importFromZip: () => Promise<Role | null>
    deleteCustom: (roleId: string) => Promise<boolean>
    openDir: () => Promise<void>
  }

  skill: {
    getAll: () => Promise<Skill[]>
    getBuiltin: () => Promise<Skill[]>
    getCustom: () => Promise<Skill[]>
    getForRole: (roleId: string) => Promise<Skill[]>
    getContent: (skillId: string) => Promise<string>
    deploy: (projectDir: string, skillIds: string[], toolType: string) => Promise<boolean>
    createCustom: (id: string, name: string, description: string, tags: string[], content: string) => Promise<Skill | null>
    deleteCustom: (skillId: string) => Promise<boolean>
    importFromContent: (content: string, skillId?: string) => Promise<Skill | null>
    importFromFile: () => Promise<Skill | null>
    importFromZip: () => Promise<Skill[] | null>
    importFromDir: () => Promise<Skill[] | null>
    openDir: () => Promise<void>
    openSkillDir: (skillId: string) => Promise<void>
  }

  team: {
    create: (config: Omit<AgentTeamConfig, 'createdAt' | 'updatedAt' | 'status'>) => Promise<AgentTeamConfig>
    launch: (teamId: string) => Promise<boolean>
    stop: (teamId: string) => Promise<boolean>
    dissolve: (teamId: string) => Promise<boolean>
    getByProject: (projectId: string) => Promise<AgentTeamConfig[]>
    getAll: () => Promise<AgentTeamConfig[]>
    onTerminalCreated: (callback: (data: { terminalId: string, toolType: string, projectId: string }) => void) => () => void
  }

  hermes: {
    isInstalled: () => Promise<boolean>
    getStatus: (projectCount: number) => Promise<HermesStatus>
    getHomeDir: () => Promise<string>
    setHomeDir: (dir: string) => Promise<void>
    isHomeDirSet: () => Promise<boolean>
    ensureContext: (projectDir: string, projectInfo: ProjectInfo) => Promise<void>
    recordActivity: (projectDir: string, activity: ActivityRecord) => Promise<void>
    generateReport: (type: 'daily' | 'weekly' | 'monthly', projectDirs: string[]) => Promise<string>
    syncProjects: (projects: ProjectInfo[]) => Promise<void>
    initProjectShared: (projectDir: string, projectInfo: ProjectInfo) => Promise<void>
    writePlan: (projectDir: string, plan: { title: string, content: string }) => Promise<string>
    getPlans: (projectDir: string) => Promise<PlanFile[]>
    writeDoc: (projectDir: string, doc: { title: string, content: string }) => Promise<string>
    getDocs: (projectDir: string) => Promise<DocFile[]>
    writeTasks: (projectDir: string, content: string) => Promise<void>
    getTasks: (projectDir: string) => Promise<string>
    getProjectStatus: (projectDir: string) => Promise<string>
    generateDashboard: (projects: ProjectInfo[]) => Promise<string>
    resetConfig: () => Promise<void>
  }

  workflow: {
    getAll: () => Promise<Workflow[]>
    getById: (workflowId: string) => Promise<Workflow | null>
    create: (workflow: Omit<Workflow, 'createdAt' | 'updatedAt'>) => Promise<Workflow>
    update: (workflowId: string, updates: Partial<Workflow>) => Promise<Workflow | null>
    delete: (workflowId: string) => Promise<boolean>
    import: (yamlContent: string) => Promise<Workflow | null>
    importFromFile: () => Promise<Workflow | null>
    export: (workflowId: string) => Promise<string | null>
    execute: (workflowId: string, params: Record<string, any>) => Promise<WorkflowExecution | null>
    copyToProject: (projectDir: string, workflowId: string) => Promise<string | null>
    getExecution: (executionId: string) => Promise<WorkflowExecution | null>
    getExecutionsByWorkflow: (workflowId: string) => Promise<WorkflowExecution[]>
    updateStepStatus: (executionId: string, stepId: string, status: StepExecution['status'], output?: string) => Promise<boolean>
    openDir: () => Promise<void>
  }

  llmWiki: {
    getAll: () => Promise<WikiKnowledgeBase[]>
    getById: (wikiId: string) => Promise<WikiKnowledgeBase | null>
    create: (name: string, description?: string) => Promise<WikiKnowledgeBase>
    import: (sourceDir?: string) => Promise<WikiKnowledgeBase | null>
    update: (wikiId: string, updates: Partial<WikiKnowledgeBase>) => Promise<WikiKnowledgeBase | null>
    remove: (wikiId: string) => Promise<boolean>
    linkToProject: (wikiId: string, projectId: string, projectDir: string) => Promise<boolean>
    unlinkFromProject: (wikiId: string, projectId: string, projectDir: string) => Promise<boolean>
    getProjectLinks: (projectDir: string) => Promise<WikiProjectLink[]>
    addDocument: (wikiId: string) => Promise<WikiDocument[] | null>
    removeDocument: (wikiId: string, docId: string) => Promise<boolean>
    getDocuments: (wikiId: string) => Promise<WikiDocument[]>
    openDir: (wikiId?: string) => Promise<void>
  }

  stats: {
    getByProject: (projectId: string) => Promise<ProjectStats>
    getAll: () => Promise<Record<string, ProjectStats>>
  }

  userSettings: {
    getAll: () => Promise<{ theme: 'dark' | 'light'; locale: 'zh-CN' | 'en-US'; devMode: boolean; pinnedTools: string[] }>
    get: (key: string) => Promise<any>
    set: (key: string, value: any) => Promise<void>
  }
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export {}
