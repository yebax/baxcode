import { create } from 'zustand'
import { devtools } from 'zustand/middleware'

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

interface BackendConfig {
  id: string
  name: string
  provider?: string  // 供应商类型：mimo, deepseek, kimi, openai, anthropic, custom 等
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string
  defaultModel: string
  contextWindow?: number
  isActive: boolean
  createdAt: number
  updatedAt: number
}

export interface Project {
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

interface TerminalSession {
  id: string
  toolType: 'claude-code' | 'codex' | 'kimi-cli' | 'gemini-cli' | 'qwen-code' | 'codebuddy' | 'hermes' | 'opencode' | 'aoe-code' | 'cline' | 'mimo-code' | 'ark-cli' | 'shell'
  projectId: string
  role: string
  status: 'idle' | 'running' | 'busy' | 'error'
  roleName?: string
  createdAt: number
}

export interface AgentTeamConfig {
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

export interface TeamMember {
  roleId: string
  roleName: string
  icon: string
  skills: string[]
  terminalId?: string
  agentMdPath?: string
  status: 'pending' | 'active' | 'idle' | 'error'
}

export interface Role {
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
}

export interface Skill {
  id: string
  name: string
  description: string
  tags: string[]
  isBuiltin: boolean
}

export interface ToolStats {
  toolType: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  requestCount: number
}

export interface ProjectStats {
  projectId: string
  cumulativeTimeMs: number
  sessionStartTime: number | null
  toolStats: ToolStats[]
  lastUsedAt: number
}

interface MenuItem {
  id: string
  level: number
  parentId: string | null
  label: string
  icon: string
  type: 'category' | 'tool' | 'role' | 'custom'
  command?: string
  promptTemplate?: string
  needsInput: boolean
  sortOrder: number
}

export type ToolPermission = 'auto' | 'review' | 'readonly'

interface AppState {
  // UI State
  activePanel: 'terminal' | 'config' | 'hermes'
  sidebarCollapsed: boolean
  activeTerminalId: string | null

  // Backend Configuration
  backends: BackendConfig[]
  activeBackendId: string | null
  toolBackendMap: Record<string, string>

  // Projects
  projects: Project[]
  activeProjectId: string | null

  // Terminals
  terminals: TerminalSession[]

  // Roles
  roles: Role[]
  activeRoleIds: Record<string, string> // projectId -> roleId

  // Skills
  skills: Skill[]
  roleSkills: Record<string, string[]> // roleId -> skillIds selected for deployment

  // Teams
  teams: AgentTeamConfig[]
  activeTeamId: string | null

  // Workflows
  workflows: Workflow[]
  activeWorkflowId: string | null
  workflowExecutions: WorkflowExecution[]

  // LLM Wiki
  wikiKnowledgeBases: WikiKnowledgeBase[]
  activeWikiId: string | null
  wikiProjectLinks: Record<string, WikiProjectLink[]>

  // Menu
  menuItems: MenuItem[]

  // Tools Config
  enabledTools: string[]
  pinnedTools: string[]
  toolPermissions: Record<string, ToolPermission>

  // Project Stats
  projectStats: Record<string, ProjectStats>

  // Pending input for terminal (filled by sidebar, consumed by terminal)
  pendingInput: { terminalId: string; text: string } | null

  // Pending tool launch (filled by ConfigPanel OAuth buttons, consumed by TerminalPanel)
  pendingToolLaunch: string | null

  // Developer mode
  devMode: boolean

  // Actions
  setEnabledTools: (tools: string[]) => void
  setToolPermissions: (permissions: Record<string, ToolPermission>) => void
  togglePinnedTool: (toolKey: string) => void
  setProjectStats: (stats: Record<string, ProjectStats>) => void
  updateProjectStats: (projectId: string, stats: ProjectStats) => void
  setActivePanel: (panel: 'terminal' | 'config' | 'hermes') => void
  toggleSidebar: () => void
  setActiveTerminal: (id: string | null) => void
  setPendingInput: (input: { terminalId: string; text: string } | null) => void
  setPendingToolLaunch: (toolType: string | null) => void
  setDevMode: (devMode: boolean) => void
  loadUserSettings: () => Promise<void>

  // Backend actions
  setBackends: (backends: BackendConfig[]) => void
  addBackend: (backend: BackendConfig) => void
  updateBackend: (id: string, updates: Partial<BackendConfig>) => void
  deleteBackend: (id: string) => void
  setActiveBackend: (id: string) => void
  setToolBackend: (toolName: string, backendId: string | null) => void

  // Project actions
  setProjects: (projects: Project[]) => void
  addProject: (project: Project) => void
  updateProject: (id: string, updates: Partial<Project>) => void
  deleteProject: (id: string) => void
  setActiveProject: (id: string | null) => void

  // Terminal actions
  addTerminal: (terminal: TerminalSession) => void
  removeTerminal: (id: string) => void
  updateTerminalStatus: (id: string, status: TerminalSession['status']) => void
  updateTerminalRoleName: (id: string, roleName: string) => void

  // Role actions
  setRoles: (roles: Role[]) => void
  setActiveRole: (projectId: string, roleId: string) => void

  // Skill actions
  setSkills: (skills: Skill[]) => void
  setRoleSkills: (roleId: string, skillIds: string[]) => void

  // Team actions
  setTeams: (teams: AgentTeamConfig[]) => void
  addTeam: (team: AgentTeamConfig) => void
  updateTeam: (id: string, updates: Partial<AgentTeamConfig>) => void
  removeTeam: (id: string) => void
  setActiveTeam: (id: string | null) => void

  // Workflow actions
  setWorkflows: (workflows: Workflow[]) => void
  addWorkflow: (workflow: Workflow) => void
  updateWorkflow: (id: string, updates: Partial<Workflow>) => void
  removeWorkflow: (id: string) => void
  setActiveWorkflow: (id: string | null) => void
  setWorkflowExecutions: (executions: WorkflowExecution[]) => void
  addWorkflowExecution: (execution: WorkflowExecution) => void
  updateWorkflowExecution: (id: string, updates: Partial<WorkflowExecution>) => void

  // LLM Wiki actions
  setWikiKnowledgeBases: (wikis: WikiKnowledgeBase[]) => void
  addWikiKnowledgeBase: (wiki: WikiKnowledgeBase) => void
  updateWikiKnowledgeBase: (id: string, updates: Partial<WikiKnowledgeBase>) => void
  removeWikiKnowledgeBase: (id: string) => void
  setActiveWiki: (id: string | null) => void
  setWikiProjectLinks: (projectId: string, links: WikiProjectLink[]) => void
}

export const useAppStore = create<AppState>()(
  devtools(
    (set) => ({
      // Initial state
      activePanel: 'terminal',
      sidebarCollapsed: false,
      activeTerminalId: null,
      backends: [],
      activeBackendId: null,
      toolBackendMap: {},
      projects: [],
      activeProjectId: null,
      terminals: [],
      roles: [],
      activeRoleIds: {},
      skills: [],
      roleSkills: {},
      teams: [],
      activeTeamId: null,
      workflows: [],
      activeWorkflowId: null,
      workflowExecutions: [],
      wikiKnowledgeBases: [],
      activeWikiId: null,
      wikiProjectLinks: {},
      menuItems: [],
      enabledTools: ['claude-code', 'codex', 'kimi-cli', 'gemini-cli', 'qwen-code', 'codebuddy', 'hermes', 'opencode', 'aoe-code', 'cline', 'mimo-code', 'ark-cli', 'shell'],
      pinnedTools: ['claude-code', 'codex', 'qwen-code', 'opencode', 'aoe-code'],
      toolPermissions: {},
      projectStats: {},
      pendingInput: null,
      pendingToolLaunch: null,
      devMode: false,

      // UI actions
      setEnabledTools: (tools) => set({ enabledTools: tools }),
      setToolPermissions: (permissions) => set({ toolPermissions: permissions }),
      togglePinnedTool: (toolKey) =>
        set((state) => {
          const pinned = state.pinnedTools.includes(toolKey)
            ? state.pinnedTools.filter((t) => t !== toolKey)
            : [...state.pinnedTools, toolKey]
          window.electronAPI?.userSettings?.set('pinnedTools', pinned)
          return { pinnedTools: pinned }
        }),
      setProjectStats: (stats) => set({ projectStats: stats }),
      updateProjectStats: (projectId, stats) =>
        set((state) => ({ projectStats: { ...state.projectStats, [projectId]: stats } })),
      setActivePanel: (panel) => set({ activePanel: panel }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setActiveTerminal: (id) => set({ activeTerminalId: id }),
      setPendingInput: (input) => set({ pendingInput: input }),
      setPendingToolLaunch: (toolType) => set({ pendingToolLaunch: toolType }),
      setDevMode: (devMode) => {
        set({ devMode })
        window.electronAPI?.userSettings?.set('devMode', devMode)
      },

      // Load user settings from main process config file on startup
      loadUserSettings: async () => {
        try {
          const settings = await window.electronAPI?.userSettings?.getAll()
          if (settings) {
            set({
              devMode: settings.devMode ?? false,
              pinnedTools: settings.pinnedTools ?? ['claude-code', 'codex', 'qwen-code', 'opencode', 'aoe-code']
            })
          }
        } catch (error) {
          console.error('Failed to load user settings:', error)
        }
      },

      // Backend actions
      setBackends: (backends) => set({ backends }),
      addBackend: (backend) => set((state) => ({ backends: [...state.backends, backend] })),
      updateBackend: (id, updates) =>
        set((state) => ({
          backends: state.backends.map((b) => (b.id === id ? { ...b, ...updates } : b))
        })),
      deleteBackend: (id) =>
        set((state) => ({
          backends: state.backends.filter((b) => b.id !== id),
          toolBackendMap: Object.fromEntries(
            Object.entries(state.toolBackendMap).filter(([, v]) => v !== id)
          )
        })),
      setActiveBackend: (id) =>
        set((state) => ({
          activeBackendId: id,
          backends: state.backends.map((b) => ({
            ...b,
            isActive: b.id === id
          }))
        })),
      setToolBackend: (toolName, backendId) =>
        set((state) => ({
          toolBackendMap: backendId
            ? { ...state.toolBackendMap, [toolName]: backendId }
            : Object.fromEntries(Object.entries(state.toolBackendMap).filter(([k]) => k !== toolName))
        })),

      // Project actions
      setProjects: (projects) => set({ projects }),
      addProject: (project) => set((state) => ({ projects: [...state.projects, project] })),
      updateProject: (id, updates) =>
        set((state) => ({
          projects: state.projects.map((p) => (p.id === id ? { ...p, ...updates } : p))
        })),
      deleteProject: (id) =>
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id)
        })),
      setActiveProject: (id) => set({ activeProjectId: id }),

      // Terminal actions
      addTerminal: (terminal) =>
        set((state) => ({
          terminals: [...state.terminals, terminal],
          activeTerminalId: terminal.id
        })),
      removeTerminal: (id) =>
        set((state) => {
          const remaining = state.terminals.filter((t) => t.id !== id)
          const activeProjectId = state.activeProjectId
          const projectRemaining = activeProjectId
            ? remaining.filter((t) => t.projectId === activeProjectId)
            : remaining
          const activeExists = remaining.some((t) => t.id === state.activeTerminalId)
          return {
            terminals: remaining,
            activeTerminalId:
              state.activeTerminalId === id || !activeExists || projectRemaining.length === 0
                ? null
                : state.activeTerminalId
          }
        }),
      updateTerminalStatus: (id, status) =>
        set((state) => ({
          terminals: state.terminals.map((t) => (t.id === id ? { ...t, status } : t))
        })),
      updateTerminalRoleName: (id, roleName) =>
        set((state) => ({
          terminals: state.terminals.map((t) => (t.id === id ? { ...t, roleName } : t))
        })),

      // Role actions
      setRoles: (roles) => set({ roles }),
      setActiveRole: (projectId, roleId) =>
        set((state) => ({
          activeRoleIds: { ...state.activeRoleIds, [projectId]: roleId }
        })),

      // Skill actions
      setSkills: (skills) => set({ skills }),
      setRoleSkills: (roleId, skillIds) =>
        set((state) => ({
          roleSkills: { ...state.roleSkills, [roleId]: skillIds }
        })),

      // Team actions
      setTeams: (teams) => set({ teams }),
      addTeam: (team) => set((state) => ({ teams: [...state.teams, team] })),
      updateTeam: (id, updates) =>
        set((state) => ({
          teams: state.teams.map((t) => (t.id === id ? { ...t, ...updates } : t))
        })),
      removeTeam: (id) =>
        set((state) => ({
          teams: state.teams.filter((t) => t.id !== id),
          activeTeamId: state.activeTeamId === id ? null : state.activeTeamId
        })),
      setActiveTeam: (id) => set({ activeTeamId: id }),

      // Workflow actions
      setWorkflows: (workflows) => set({ workflows }),
      addWorkflow: (workflow) => set((state) => ({ workflows: [...state.workflows, workflow] })),
      updateWorkflow: (id, updates) =>
        set((state) => ({
          workflows: state.workflows.map((w) => (w.id === id ? { ...w, ...updates } : w))
        })),
      removeWorkflow: (id) =>
        set((state) => ({
          workflows: state.workflows.filter((w) => w.id !== id),
          activeWorkflowId: state.activeWorkflowId === id ? null : state.activeWorkflowId
        })),
      setActiveWorkflow: (id) => set({ activeWorkflowId: id }),
      setWorkflowExecutions: (executions) => set({ workflowExecutions: executions }),
      addWorkflowExecution: (execution) => set((state) => ({ workflowExecutions: [...state.workflowExecutions, execution] })),
      updateWorkflowExecution: (id, updates) =>
        set((state) => ({
          workflowExecutions: state.workflowExecutions.map((e) => (e.id === id ? { ...e, ...updates } : e))
        })),

      // LLM Wiki actions
      setWikiKnowledgeBases: (wikis) => set({ wikiKnowledgeBases: wikis }),
      addWikiKnowledgeBase: (wiki) => set((state) => ({ wikiKnowledgeBases: [...state.wikiKnowledgeBases, wiki] })),
      updateWikiKnowledgeBase: (id, updates) =>
        set((state) => ({
          wikiKnowledgeBases: state.wikiKnowledgeBases.map((w) => (w.id === id ? { ...w, ...updates } : w))
        })),
      removeWikiKnowledgeBase: (id) =>
        set((state) => ({
          wikiKnowledgeBases: state.wikiKnowledgeBases.filter((w) => w.id !== id),
          activeWikiId: state.activeWikiId === id ? null : state.activeWikiId
        })),
      setActiveWiki: (id) => set({ activeWikiId: id }),
      setWikiProjectLinks: (projectId, links) =>
        set((state) => ({ wikiProjectLinks: { ...state.wikiProjectLinks, [projectId]: links } }))
    }),
    { name: 'baxcode-store' }
  )
)
