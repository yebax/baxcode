import { contextBridge, ipcRenderer, clipboard } from 'electron'

// Developer mode flag controlled by the renderer. When enabled, all terminal
// data received from the main process is printed to the console.
let devMode = false

// Expose protected methods that allow the renderer process to use
// ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Clipboard
  clipboard: {
    writeText: (text: string) => clipboard.writeText(text),
    readText: () => clipboard.readText()
  },

  // Shell
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url)
  },


  // Backend configuration
  backend: {
    getAll: () => ipcRenderer.invoke('backend:getAll'),
    getActive: () => ipcRenderer.invoke('backend:getActive'),
    add: (config: any) => ipcRenderer.invoke('backend:add', config),
    update: (id: string, config: any) => ipcRenderer.invoke('backend:update', id, config),
    delete: (id: string) => ipcRenderer.invoke('backend:delete', id),
    setActive: (id: string) => ipcRenderer.invoke('backend:setActive', id),
    setToolActive: (toolName: string, backendId: string | null) => ipcRenderer.invoke('backend:setToolActive', toolName, backendId),
    getToolActive: (toolName: string) => ipcRenderer.invoke('backend:getToolActive', toolName),
    getToolBackendMap: () => ipcRenderer.invoke('backend:getToolBackendMap'),
    testConnection: (id: string) => ipcRenderer.invoke('backend:testConnection', id)
  },

  // Terminal management
  terminal: {
    create: (options: any) => ipcRenderer.invoke('terminal:create', options),
    write: (id: string, data: string) => {
      if (devMode) {
        console.log(`[terminal:write ${id}]`, data)
      }
      return ipcRenderer.invoke('terminal:write', id, data)
    },
    resize: (id: string, cols: number, rows: number) => ipcRenderer.invoke('terminal:resize', id, cols, rows),
    kill: (id: string) => ipcRenderer.invoke('terminal:kill', id),
    setDevMode: (enabled: boolean) => {
      devMode = enabled
      ipcRenderer.invoke('terminal:setDevMode', enabled).catch(() => {})
    },
    onData: (callback: (id: string, data: string) => void) => {
      const handler = (_: any, id: string, data: string) => {
        if (devMode) {
          console.log(`[terminal:data ${id}]`, data)
        }
        callback(id, data)
      }
      ipcRenderer.on('terminal:data', handler)
      return () => ipcRenderer.removeListener('terminal:data', handler)
    },
    onExit: (callback: (id: string, code: number) => void) => {
      const handler = (_: any, id: string, code: number) => callback(id, code)
      ipcRenderer.on('terminal:exit', handler)
      return () => ipcRenderer.removeListener('terminal:exit', handler)
    }
  },

  // App lifecycle
  app: {
    onBeforeClose: (callback: (reply: (canClose: boolean) => void) => void) => {
      const handler = (_: any, requestId: string) => {
        callback((canClose: boolean) => {
          ipcRenderer.send('app:beforeClose:reply', requestId, canClose)
        })
      }
      ipcRenderer.on('app:beforeClose', handler)
      return () => {
        ipcRenderer.removeListener('app:beforeClose', handler)
      }
    },
    getLogsPath: () => ipcRenderer.invoke('app:getLogsPath'),
    openLogs: () => ipcRenderer.invoke('app:openLogs')
  },

  // Menu commands
  menu: {
    execute: (terminalId: string, command: string) => ipcRenderer.invoke('menu:execute', terminalId, command)
  },

  // CLI Tools
  cliTools: {
    getAll: () => ipcRenderer.invoke('cli-tools:getAll'),
    getPath: (toolName: string) => ipcRenderer.invoke('cli-tools:getPath', toolName),
    isInstalled: (toolName: string) => ipcRenderer.invoke('cli-tools:isInstalled', toolName)
  },

  // Tools config
  toolsConfig: {
    getEnabled: () => ipcRenderer.invoke('tools-config:getEnabled'),
    getAll: () => ipcRenderer.invoke('tools-config:getAll'),
    getPath: () => ipcRenderer.invoke('tools-config:getPath'),
    getPermissions: () => ipcRenderer.invoke('tools-config:getPermissions')
  },

  // Project management
  project: {
    getAll: () => ipcRenderer.invoke('project:getAll'),
    getActive: () => ipcRenderer.invoke('project:getActive'),
    create: (config: any) => ipcRenderer.invoke('project:create', config),
    update: (id: string, config: any) => ipcRenderer.invoke('project:update', id, config),
    delete: (id: string, deleteSharedDir?: boolean) => ipcRenderer.invoke('project:delete', id, deleteSharedDir),
    setActive: (id: string) => ipcRenderer.invoke('project:setActive', id),
    selectDirectory: () => ipcRenderer.invoke('project:selectDirectory'),
    openInExplorer: (path: string) => ipcRenderer.invoke('project:openInExplorer', path),
    openInVSCode: (path: string) => ipcRenderer.invoke('project:openInVSCode', path),
    getLastModified: (dirPath: string) => ipcRenderer.invoke('project:getLastModified', dirPath),
    getSize: (dirPath: string) => ipcRenderer.invoke('project:getSize', dirPath)
  },

  // Role management
  role: {
    getAll: () => ipcRenderer.invoke('role:getAll'),
    getById: (id: string) => ipcRenderer.invoke('role:getById', id),
    getBuiltin: () => ipcRenderer.invoke('role:getBuiltin'),
    getCustom: () => ipcRenderer.invoke('role:getCustom'),
    getPrompt: (roleId: string) => ipcRenderer.invoke('role:getPrompt', roleId),
    getProfile: (roleId: string) => ipcRenderer.invoke('role:getProfile', roleId),
    getPromptForAny: (roleId: string) => ipcRenderer.invoke('role:getPromptForAny', roleId),
    getProfileForAny: (roleId: string) => ipcRenderer.invoke('role:getProfileForAny', roleId),
    copyToProject: (projectDir: string, roleId: string) => ipcRenderer.invoke('role:copyToProject', projectDir, roleId),
    generateInitPrompt: (projectDir: string, roleId: string) => ipcRenderer.invoke('role:generateInitPrompt', projectDir, roleId),
    writeToFile: (projectDir: string, roleId: string) => ipcRenderer.invoke('role:writeToFile', projectDir, roleId),
    clearFromProject: (projectDir: string) => ipcRenderer.invoke('role:clearFromProject', projectDir),
    createCustom: (id: string, name: string, icon: string, iconBg: string, systemPrompt: string, profile: string, skills?: string[], wikiIds?: string[], workflowIds?: string[]) => ipcRenderer.invoke('role:createCustom', id, name, icon, iconBg, systemPrompt, profile, skills, wikiIds, workflowIds),
    updateCustom: (id: string, updates: any) => ipcRenderer.invoke('role:updateCustom', id, updates),
    exportCustom: (roleId: string) => ipcRenderer.invoke('role:exportCustom', roleId),
    importFromZip: () => ipcRenderer.invoke('role:importFromZip'),
    deleteCustom: (roleId: string) => ipcRenderer.invoke('role:deleteCustom', roleId),
    openDir: () => ipcRenderer.invoke('role:openDir')
  },

  // Skill management
  skill: {
    getAll: () => ipcRenderer.invoke('skill:getAll'),
    getBuiltin: () => ipcRenderer.invoke('skill:getBuiltin'),
    getCustom: () => ipcRenderer.invoke('skill:getCustom'),
    getForRole: (roleId: string) => ipcRenderer.invoke('skill:getForRole', roleId),
    getContent: (skillId: string) => ipcRenderer.invoke('skill:getContent', skillId),
    deploy: (projectDir: string, skillIds: string[], toolType: string) => ipcRenderer.invoke('skill:deploy', projectDir, skillIds, toolType),
    createCustom: (id: string, name: string, description: string, tags: string[], content: string) => ipcRenderer.invoke('skill:createCustom', id, name, description, tags, content),
    deleteCustom: (skillId: string) => ipcRenderer.invoke('skill:deleteCustom', skillId),
    importFromContent: (content: string, skillId?: string) => ipcRenderer.invoke('skill:importFromContent', content, skillId),
    importFromFile: () => ipcRenderer.invoke('skill:importFromFile'),
    importFromZip: () => ipcRenderer.invoke('skill:importFromZip'),
    importFromDir: () => ipcRenderer.invoke('skill:importFromDir'),
    openDir: () => ipcRenderer.invoke('skill:openDir'),
    openSkillDir: (skillId: string) => ipcRenderer.invoke('skill:openSkillDir', skillId)
  },

  // Team management
  team: {
    create: (config: any) => ipcRenderer.invoke('team:create', config),
    launch: (teamId: string) => ipcRenderer.invoke('team:launch', teamId),
    stop: (teamId: string) => ipcRenderer.invoke('team:stop', teamId),
    dissolve: (teamId: string) => ipcRenderer.invoke('team:dissolve', teamId),
    getByProject: (projectId: string) => ipcRenderer.invoke('team:getByProject', projectId),
    getAll: () => ipcRenderer.invoke('team:getAll'),
    onTerminalCreated: (callback: (data: { terminalId: string, toolType: string, projectId: string }) => void) => {
      const handler = (_: any, data: any) => callback(data)
      ipcRenderer.on('team:terminal-created', handler)
      return () => ipcRenderer.removeListener('team:terminal-created', handler)
    }
  },

  // Hermes Agent
  hermes: {
    isInstalled: () => ipcRenderer.invoke('hermes:isInstalled'),
    getStatus: (projectCount: number) => ipcRenderer.invoke('hermes:getStatus', projectCount),
    getHomeDir: () => ipcRenderer.invoke('hermes:getHomeDir'),
    setHomeDir: (dir: string) => ipcRenderer.invoke('hermes:setHomeDir', dir),
    isHomeDirSet: () => ipcRenderer.invoke('hermes:isHomeDirSet'),
    ensureContext: (projectDir: string, projectInfo: any) => ipcRenderer.invoke('hermes:ensureContext', projectDir, projectInfo),
    recordActivity: (projectDir: string, activity: any) => ipcRenderer.invoke('hermes:recordActivity', projectDir, activity),
    generateReport: (type: string, projectDirs: string[]) => ipcRenderer.invoke('hermes:generateReport', type, projectDirs),
    syncProjects: (projects: any[]) => ipcRenderer.invoke('hermes:syncProjects', projects),
    initProjectShared: (projectDir: string, projectInfo: any) => ipcRenderer.invoke('hermes:initProjectShared', projectDir, projectInfo),
    writePlan: (projectDir: string, plan: { title: string, content: string }) => ipcRenderer.invoke('hermes:writePlan', projectDir, plan),
    getPlans: (projectDir: string) => ipcRenderer.invoke('hermes:getPlans', projectDir),
    writeDoc: (projectDir: string, doc: { title: string, content: string }) => ipcRenderer.invoke('hermes:writeDoc', projectDir, doc),
    getDocs: (projectDir: string) => ipcRenderer.invoke('hermes:getDocs', projectDir),
    writeTasks: (projectDir: string, content: string) => ipcRenderer.invoke('hermes:writeTasks', projectDir, content),
    getTasks: (projectDir: string) => ipcRenderer.invoke('hermes:getTasks', projectDir),
    getProjectStatus: (projectDir: string) => ipcRenderer.invoke('hermes:getProjectStatus', projectDir),
    generateDashboard: (projects: any[]) => ipcRenderer.invoke('hermes:generateDashboard', projects),
    resetConfig: () => ipcRenderer.invoke('hermes:resetConfig')
  },

  // Workflow
  workflow: {
    getAll: () => ipcRenderer.invoke('workflow:getAll'),
    getById: (workflowId: string) => ipcRenderer.invoke('workflow:getById', workflowId),
    create: (workflow: any) => ipcRenderer.invoke('workflow:create', workflow),
    update: (workflowId: string, updates: any) => ipcRenderer.invoke('workflow:update', workflowId, updates),
    delete: (workflowId: string) => ipcRenderer.invoke('workflow:delete', workflowId),
    import: (yamlContent: string) => ipcRenderer.invoke('workflow:import', yamlContent),
    importFromFile: () => ipcRenderer.invoke('workflow:importFromFile'),
    export: (workflowId: string) => ipcRenderer.invoke('workflow:export', workflowId),
    execute: (workflowId: string, params: Record<string, any>) => ipcRenderer.invoke('workflow:execute', workflowId, params),
    copyToProject: (projectDir: string, workflowId: string) => ipcRenderer.invoke('workflow:copyToProject', projectDir, workflowId),
    getExecution: (executionId: string) => ipcRenderer.invoke('workflow:getExecution', executionId),
    getExecutionsByWorkflow: (workflowId: string) => ipcRenderer.invoke('workflow:getExecutionsByWorkflow', workflowId),
    updateStepStatus: (executionId: string, stepId: string, status: string, output?: string) => ipcRenderer.invoke('workflow:updateStepStatus', executionId, stepId, status, output),
    openDir: () => ipcRenderer.invoke('workflow:openDir')
  },

  // LLM Wiki Knowledge Base
  llmWiki: {
    getAll: () => ipcRenderer.invoke('llmWiki:getAll'),
    getById: (wikiId: string) => ipcRenderer.invoke('llmWiki:getById', wikiId),
    create: (name: string, description?: string) => ipcRenderer.invoke('llmWiki:create', name, description),
    import: (sourceDir?: string) => ipcRenderer.invoke('llmWiki:import', sourceDir),
    update: (wikiId: string, updates: any) => ipcRenderer.invoke('llmWiki:update', wikiId, updates),
    remove: (wikiId: string) => ipcRenderer.invoke('llmWiki:remove', wikiId),
    linkToProject: (wikiId: string, projectId: string, projectDir: string) => ipcRenderer.invoke('llmWiki:linkToProject', wikiId, projectId, projectDir),
    unlinkFromProject: (wikiId: string, projectId: string, projectDir: string) => ipcRenderer.invoke('llmWiki:unlinkFromProject', wikiId, projectId, projectDir),
    getProjectLinks: (projectDir: string) => ipcRenderer.invoke('llmWiki:getProjectLinks', projectDir),
    addDocument: (wikiId: string) => ipcRenderer.invoke('llmWiki:addDocument', wikiId),
    removeDocument: (wikiId: string, docId: string) => ipcRenderer.invoke('llmWiki:removeDocument', wikiId, docId),
    getDocuments: (wikiId: string) => ipcRenderer.invoke('llmWiki:getDocuments', wikiId),
    openDir: (wikiId?: string) => ipcRenderer.invoke('llmWiki:openDir', wikiId)
  },

  // Project Stats
  stats: {
    getByProject: (projectId: string) => ipcRenderer.invoke('stats:getByProject', projectId),
    getAll: () => ipcRenderer.invoke('stats:getAll')
  },

  // User Settings
  userSettings: {
    getAll: () => ipcRenderer.invoke('user-settings:getAll'),
    get: (key: string) => ipcRenderer.invoke('user-settings:get', key),
    set: (key: string, value: any) => ipcRenderer.invoke('user-settings:set', key, value)
  }
})
