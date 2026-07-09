import { app, ipcMain, BrowserWindow } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, appendFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { cliToolsService } from './cli-tools'
import { backendService, type BackendConfig } from './backend'
import { embeddedProxy } from './proxy'
import { hermesService } from './hermes'
import { projectService } from './project'
import { statsService } from './stats'
import { type ToolPermission } from './tools-config'
import { logger } from './logger'

// Dynamic import for node-pty to handle native module loading
let pty: any = null

async function loadPty() {
  if (!pty) {
    try {
      pty = await import('node-pty')
    } catch (error) {
      console.error('Failed to load node-pty:', error)
      throw error
    }
  }
  return pty
}

interface TerminalInstance {
  id: string
  pty: any
  toolType: string
  projectId: string
}

class TerminalService {
  private terminals: Map<string, TerminalInstance> = new Map()
  private devMode = false

  setDevMode(enabled: boolean): void {
    this.devMode = enabled
    logger.setFileLogging(enabled)
    console.log('[Terminal] File logging:', enabled)
  }

  private logTerminalData(id: string, data: string, direction: 'OUT' | 'WRITE'): void {
    if (!this.devMode) return
    try {
      const logDir = join(app.getPath('userData'), 'logs')
      if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true })
      const lines = data.split(/\r?\n/)
      const timestamp = new Date().toISOString()
      for (const line of lines) {
        if (line === '') continue
        const isError = /\b(error|exception|failed|traceback|fatal|uncaught|unhandled|panic|errno)\b/i.test(line)
        const level = isError ? 'ERROR' : 'INFO'
        appendFileSync(
          join(logDir, `terminal-${id}.log`),
          `[${timestamp}] [${level}] [${direction}] ${line}\n`,
          'utf-8'
        )
      }
    } catch {}
  }

  async create(options: {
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
  }): Promise<boolean> {
    if (this.terminals.has(options.id)) {
      return false
    }

    try {
      const ptyModule = await loadPty()
      const cwd = options.cwd || process.cwd()

      // Ensure .baxcode directory exists when opening AI tools
      if (options.toolType !== 'shell' && options.cwd) {
        projectService.createSharedDirectory(options.cwd)
      }

      // Determine shell and arguments based on tool type
      let shell: string
      let args: string[] = []
      let spawnDirectly = false

      if (options.toolType === 'shell') {
        // Direct shell terminal — support cmd, powershell, git-bash on Windows
        if (process.platform === 'win32') {
          switch (options.shellType) {
            case 'powershell':
              shell = 'powershell.exe'
              args = ['-NoLogo']
              break
            case 'git-bash': {
              // Try common Git Bash locations
              const gitBashPaths = [
                'C:\\Program Files\\Git\\bin\\bash.exe',
                'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
                join(process.env['LOCALAPPDATA'] || '', 'Programs\\Git\\bin\\bash.exe')
              ]
              // Also try to detect from git in PATH
              try {
                const { execSync } = require('child_process')
                const gitPath = execSync('where git', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] }).trim().split(/\r?\n/)[0].trim()
                // git could be at {GitRoot}/cmd/git.exe or {GitRoot}/mingw64/bin/git.exe
                // bash.exe is at {GitRoot}/bin/bash.exe
                // Try multiple parent levels to find the Git root
                for (let i = 2; i <= 4; i++) {
                  let candidate = gitPath
                  for (let j = 0; j < i; j++) candidate = join(candidate, '..')
                  const bashPath = join(candidate, 'bin', 'bash.exe')
                  if (existsSync(bashPath)) {
                    gitBashPaths.unshift(bashPath)
                    break
                  }
                }
              } catch {}
              let gitBash = gitBashPaths.find((p) => existsSync(p))
              // If not found, prompt user to select
              if (!gitBash) {
                try {
                  const { dialog } = require('electron')
                  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
                  if (win) {
                    const result = await dialog.showOpenDialog(win, {
                      title: '选择 Git Bash 的 bash.exe',
                      filters: [{ name: 'bash.exe', extensions: ['exe'] }],
                      properties: ['openFile']
                    })
                    if (!result.canceled && result.filePaths[0]) {
                      gitBash = result.filePaths[0]
                    }
                  }
                } catch {}
              }
              shell = gitBash || 'bash'
              break
            }
            default:
              shell = 'cmd.exe'
          }
        } else {
          shell = 'bash'
        }
      } else if (options.toolType === 'codex' || options.toolType === 'opencode' || options.toolType === 'kimi-cli' || options.toolType === 'qwen-code' || options.toolType === 'codebuddy' || options.toolType === 'aoe-code' || options.toolType === 'cline' || options.toolType === 'mimo-code') {
        // Try native exe first, then JS entry with node, then .cmd script
        const toolPath = cliToolsService.getToolPath(options.toolType)
        const toolEntry = cliToolsService.getToolEntry(options.toolType)
        if (toolPath && existsSync(toolPath) && !toolPath.endsWith('.cmd') && !toolPath.endsWith('.bat')) {
          // Native binary (exe)
          shell = toolPath
          args = this.buildToolArgs(options.toolType, options.continueSession, cwd, options.permission)
          spawnDirectly = true
        } else if (toolEntry && existsSync(toolEntry)) {
          // JS entry — use node to execute (avoids hardcoded .cmd paths)
          const runtimeNode = app.isPackaged
            ? join(process.resourcesPath, 'cli-tools', 'runtime', 'node.exe')
            : join(app.getAppPath(), 'cli-tools', 'runtime', 'node.exe')
          shell = existsSync(runtimeNode) ? runtimeNode : process.execPath
          args = [toolEntry, ...this.buildToolArgs(options.toolType, options.continueSession, cwd, options.permission)]
          spawnDirectly = true
        } else {
          shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
        }
      } else if (options.toolType === 'hermes') {
        // Hermes Agent: spawn the executable directly.  Using winpty on Windows
        // (useConpty: false) avoids duplicated redraws in the xterm.js panel.
        const toolPath = cliToolsService.getToolPath(options.toolType)
        if (toolPath && existsSync(toolPath)) {
          const isScript = toolPath.endsWith('.cmd') || toolPath.endsWith('.bat') || toolPath.endsWith('.ps1')
          if (isScript) {
            shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
            args = ['/c', toolPath]
          } else {
            shell = toolPath
            args = this.buildToolArgs(options.toolType, options.continueSession, cwd, options.permission)
          }
          spawnDirectly = true
        } else {
          shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
        }
      } else {
        // claude-code: try native exe, then shell
        const toolPath = cliToolsService.getToolPath(options.toolType)
        if (toolPath && existsSync(toolPath) && !toolPath.endsWith('.cmd') && !toolPath.endsWith('.bat')) {
          shell = toolPath
          args = this.buildToolArgs(options.toolType, options.continueSession, cwd, options.permission)
          spawnDirectly = true
        } else {
          shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
        }
      }

      // Get environment variables for AI tools (per-tool backend, not global)
      const activeBackend = backendService.getToolActive(options.toolType)

      // Rewrite tool-specific config files with the current proxy route before launching.
      // This guarantees each AI tool talks to the embedded proxy instead of a stale backend URL.
      let hermesHomeEnv: string | undefined
      if (options.toolType !== 'shell') {
        const proxyBaseUrl = `${embeddedProxy.getUrl()}/tool/${options.toolType}`
        const backend = activeBackend || (options.toolType === 'hermes' ? backendService.getActive() : null)
        if (backend) {
          hermesHomeEnv = this.prepareToolConfig(options.toolType, backend, proxyBaseUrl)
        }
      }

      const baseEnv: Record<string, string> = {
        ...process.env,
        TERM: 'xterm-256color',
        LANG: 'en_US.UTF-8',
        LC_ALL: 'en_US.UTF-8',
        COLORTERM: 'truecolor',
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        CHARSET: 'utf-8'
      }

      const env = options.toolType === 'shell'
        ? { ...baseEnv, ...options.env }
        : {
            ...baseEnv,
            ...cliToolsService.getToolEnvironment(options.toolType, {
              openaiBaseUrl: activeBackend?.openaiBaseUrl || '',
              anthropicBaseUrl: activeBackend?.anthropicBaseUrl || '',
              apiKey: activeBackend?.apiKey || '',
              proxyUrl: `${embeddedProxy.getUrl()}/tool/${options.toolType}`
            }),
            ...(hermesHomeEnv ? { HERMES_HOME: hermesHomeEnv } : {}),
            ...options.env
          }

      const spawnOptions: any = {
        name: options.toolType === 'hermes' ? 'vt100' : 'xterm-256color',
        cols: options.cols ?? 80,
        rows: options.rows ?? 30,
        cwd,
        env
      }

      // On Windows, explicitly use ConPTY to avoid visible console window.
      if (process.platform === 'win32') {
        spawnOptions.useConpty = options.toolType !== 'hermes'
        spawnOptions.conptyInheritCursor = options.toolType !== 'hermes'
      }

      // Hermes redraws its full-screen REPL; winpty + TERM=vt100 keeps it clean.
      if (options.toolType === 'hermes') {
        env.TERM = 'vt100'
      }

      console.log(`[Terminal] Spawning ${options.toolType} pty at ${spawnOptions.cols}x${spawnOptions.rows}`)

      // Truncate Hermes raw log at the start of each session for debugging.
      if (options.toolType === 'hermes') {
        try {
          const logDir = join(app.getPath('userData'), 'logs')
          if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true })
          writeFileSync(join(logDir, 'hermes-raw.log'), `--- hermes session ${options.id} ---\n`, 'utf-8')
        } catch {}
      }

      let ptyProcess
      try {
        ptyProcess = ptyModule.spawn(shell, args, spawnOptions)
      } catch (spawnError) {
        // If direct spawn of exe fails, fall back to shell + write command
        if (spawnDirectly) {
          console.warn(`Direct spawn of ${shell} failed, falling back to shell:`, spawnError)
          shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
          spawnDirectly = false
          ptyProcess = ptyModule.spawn(shell, [], spawnOptions)
        } else {
          throw spawnError
        }
      }

      this.terminals.set(options.id, {
        id: options.id,
        pty: ptyProcess,
        toolType: options.toolType,
        projectId: options.projectId
      })

      // Start session tracking if this is the first terminal for the project
      if (this.getTerminalCountByProject(options.projectId) === 1) {
        statsService.startSession(options.projectId)
      }

      // Forward output to renderer
      ptyProcess.onData((data: string) => {
        if (options.toolType === 'hermes') {
          try {
            const logDir = join(app.getPath('userData'), 'logs')
            if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true })
            appendFileSync(join(logDir, 'hermes-raw.log'), data, 'utf-8')
          } catch {}
        }
        if (this.devMode) {
          this.logTerminalData(options.id, data, 'OUT')
        }
        const windows = BrowserWindow.getAllWindows()
        if (windows.length > 0) {
          windows[0].webContents.send('terminal:data', options.id, data)
        }
      })

      ptyProcess.onExit(({ exitCode }: { exitCode: number }) => {
        const windows = BrowserWindow.getAllWindows()
        if (windows.length > 0) {
          windows[0].webContents.send('terminal:exit', options.id, exitCode)
        }
        this.terminals.delete(options.id)
        // End session tracking if this was the last terminal for the project
        if (this.getTerminalCountByProject(options.projectId) === 0) {
          statsService.endSession(options.projectId)
        }
      })

      // For AI tools launched via shell (scripts), send the launch command after a short delay
      if (options.toolType !== 'shell' && !spawnDirectly) {
        const toolEntry = cliToolsService.getToolEntry(options.toolType)
        const toolPath = cliToolsService.getToolPath(options.toolType)
        const toolArgs = this.buildToolArgs(options.toolType, options.continueSession, cwd, options.permission).join(' ')
        setTimeout(() => {
          // Prefer node + JS entry over .cmd scripts (avoids hardcoded absolute paths)
          if (toolEntry && existsSync(toolEntry)) {
            const runtimeNode = app.isPackaged
              ? join(process.resourcesPath, 'cli-tools', 'runtime', 'node.exe')
              : join(app.getAppPath(), 'cli-tools', 'runtime', 'node.exe')
            const nodeCmd = existsSync(runtimeNode) ? `"${runtimeNode}"` : `"${process.execPath}"`
            if (process.platform === 'win32') {
              ptyProcess.write(`chcp 65001 >nul && ${nodeCmd} "${toolEntry}"${toolArgs ? ' ' + toolArgs : ''}\r`)
            } else {
              ptyProcess.write(`${nodeCmd} "${toolEntry}"${toolArgs ? ' ' + toolArgs : ''}\r`)
            }
          } else if (toolPath) {
            // Fallback to .cmd / system command
            const needsQuotes = toolPath.includes(' ')
            const command = needsQuotes ? `"${toolPath}"` : toolPath
            if (process.platform === 'win32') {
              ptyProcess.write(`chcp 65001 >nul && ${command}${toolArgs ? ' ' + toolArgs : ''}\r`)
            } else {
              ptyProcess.write(`${command}${toolArgs ? ' ' + toolArgs : ''}\r`)
            }
          } else {
            // Try to launch with npx or direct command
            const base = options.toolType === 'claude-code' ? 'claude'
              : options.toolType === 'codex' ? 'codex'
              : options.toolType === 'kimi-cli' ? 'kimi-cli'
              : options.toolType === 'gemini-cli' ? 'gemini'
              : options.toolType === 'qwen-code' ? 'qwen'
              : options.toolType === 'codebuddy' ? 'codebuddy'
              : options.toolType === 'hermes' ? 'hermes'
              : options.toolType === 'aoe-code' ? 'aoe-code'
              : options.toolType === 'cline' ? 'cline'
              : options.toolType === 'mimo-code' ? 'mimo'
              : options.toolType
            if (process.platform === 'win32') {
              ptyProcess.write(`chcp 65001 >nul && ${base}${toolArgs ? ' ' + toolArgs : ''}\r`)
            } else {
              ptyProcess.write(`${base}${toolArgs ? ' ' + toolArgs : ''}\r`)
            }
          }

          // Gemini CLI — fallback: auto-select "Use Gemini API Key" if prompt still appears
          if (options.toolType === 'gemini-cli') {
            setTimeout(() => {
              ptyProcess.write('\x1b[B')   // Down arrow
              setTimeout(() => {
                ptyProcess.write('\r')      // Enter to confirm
              }, 500)
            }, 4000)
          }

          // CodeBuddy — auto-select "Log in via Chinese Site"
          if (options.toolType === 'codebuddy') {
            setTimeout(() => {
              ptyProcess.write('\r')
            }, 2000)
          }
        }, 500)
      }

      return true
    } catch (error) {
      console.error('Failed to create terminal:', error)
      return false
    }
  }

  private buildToolArgs(toolType: string, continueSession?: boolean, cwd?: string, permission?: ToolPermission): string[] {
    const args: string[] = []
    const isAuto = permission === 'auto'

    switch (toolType) {
      case 'claude-code': {
        // --bare: skip update checks, plugin sync, keychain, etc.
        // Required when running as bundled standalone exe (not npm global install)
        args.push('--bare')
        // Only add --continue if user explicitly requested AND a session exists
        if (continueSession && cwd) {
          const claudeProjectsDir = join(homedir(), '.claude', 'projects')
          const encoded = cwd.replace(/^[A-Z]:/, (m) => m.toUpperCase()).replace(/[\/\\:]/g, '-')
          const projectDir = join(claudeProjectsDir, encoded)
          if (existsSync(projectDir)) {
            args.push('--continue')
          }
        }
        break
      }
      case 'codex':
        if (isAuto) {
          args.push('--dangerously-bypass-approvals-and-sandbox')
        }
        break
      case 'kimi-cli':
        if (isAuto) {
          args.push('--yolo')
        }
        break
      case 'gemini-cli':
        if (isAuto) {
          args.push('--yolo')
        }
        if (continueSession) args.push('--resume', 'latest')
        break
      case 'qwen-code':
        if (continueSession) args.push('--continue')
        if (isAuto) {
          args.push('--yolo')
        }
        break
      case 'codebuddy':
        // CodeBuddy: no known auto-approve flag
        break
      case 'hermes':
        if (continueSession) args.push('--continue')
        break
      case 'aoe-code':
        if (cwd) {
          const baxcodeDir = join(homedir(), app.isPackaged ? '.baxcode' : '.baxcode-dev')
          const aoeProjectsDir = join(baxcodeDir, 'aoe', 'projects')
          const encoded = cwd.replace(/^[A-Z]:/, (m) => m.toUpperCase()).replace(/[\/\\:]/g, '-')
          const projectDir = join(aoeProjectsDir, encoded)
          if (existsSync(projectDir)) {
            args.push('-c')
          }
        }
        break
      case 'cline':
        if (isAuto) {
          args.push('--yolo')
        }
        break
      case 'mimo-code':
        break
    }

    return args
  }

  private prepareToolConfig(toolType: string, backend: BackendConfig, proxyBaseUrl: string): string | undefined {
    const proxyWithV1 = proxyBaseUrl + '/v1'

    switch (toolType) {
      case 'claude-code':
        backendService.writeClaudeConfig(backend, proxyBaseUrl)
        break
      case 'codex':
        backendService.writeCodexConfig({ ...backend, openaiBaseUrl: proxyWithV1 })
        break
      case 'qwen-code':
        backendService.writeQwenConfig({ ...backend, openaiBaseUrl: proxyWithV1 })
        break
      case 'kimi-cli':
        backendService.writeKimiConfig(backend)
        break
      case 'gemini-cli':
        backendService.writeGeminiConfig(backend)
        break
      case 'codebuddy':
        backendService.writeCodeBuddyConfig({ ...backend, openaiBaseUrl: proxyWithV1 })
        break
      case 'hermes': {
        const hermesHome = hermesService.getHomeDir()
        backendService.writeHermesConfig({ ...backend, openaiBaseUrl: proxyWithV1 }, hermesHome)
        return hermesHome
      }
      case 'opencode':
        backendService.writeOpenCodeConfig({ ...backend, openaiBaseUrl: proxyBaseUrl })
        break
      case 'aoe-code':
        backendService.writeAoeConfig({ ...backend, openaiBaseUrl: proxyBaseUrl })
        break
      case 'cline':
        backendService.writeClineConfig(backend)
        break
      case 'mimo-code':
        backendService.writeMimoConfig({ ...backend, openaiBaseUrl: proxyBaseUrl })
        break
      default:
        break
    }

    return undefined
  }

  write(id: string, data: string): boolean {
    const terminal = this.terminals.get(id)
    if (!terminal) return false

    if (this.devMode) {
      this.logTerminalData(id, data, 'WRITE')
    }

    terminal.pty.write(data)
    return true
  }

  resize(id: string, cols: number, rows: number): boolean {
    const terminal = this.terminals.get(id)
    if (!terminal) return false

    terminal.pty.resize(cols, rows)
    return true
  }

  kill(id: string): boolean {
    const terminal = this.terminals.get(id)
    if (!terminal) return false

    terminal.pty.kill()
    this.terminals.delete(id)
    // End session tracking if this was the last terminal for the project
    if (this.getTerminalCountByProject(terminal.projectId) === 0) {
      statsService.endSession(terminal.projectId)
    }
    return true
  }

  killAll(): void {
    const projectIds = new Set<string>()
    for (const terminal of this.terminals.values()) {
      projectIds.add(terminal.projectId)
      terminal.pty.kill()
    }
    this.terminals.clear()
    // End all active sessions
    for (const projectId of projectIds) {
      statsService.endSession(projectId)
    }
  }

  executeCommand(id: string, command: string): boolean {
    const terminal = this.terminals.get(id)
    if (!terminal) return false

    // Write command followed by newline
    terminal.pty.write(command + '\r')
    return true
  }

  getTerminal(id: string): TerminalInstance | undefined {
    return this.terminals.get(id)
  }

  getProjectIdByTool(toolType: string): string | null {
    for (const terminal of this.terminals.values()) {
      if (terminal.toolType === toolType) {
        return terminal.projectId
      }
    }
    return null
  }

  getActiveProjectId(): string | null {
    for (const terminal of this.terminals.values()) {
      return terminal.projectId
    }
    return null
  }

  private getTerminalCountByProject(projectId: string): number {
    let count = 0
    for (const terminal of this.terminals.values()) {
      if (terminal.projectId === projectId) count++
    }
    return count
  }
}

export const terminalService = new TerminalService()

export function registerTerminalIPC(): void {
  // Add IPC handler to get CLI tools info
  ipcMain.handle('cli-tools:getAll', () => {
    return cliToolsService.getAllTools()
  })

  ipcMain.handle('cli-tools:getPath', (_, toolName) => {
    return cliToolsService.getToolPath(toolName)
  })

  ipcMain.handle('cli-tools:isInstalled', (_, toolName) => {
    return cliToolsService.isToolInstalled(toolName)
  })

  ipcMain.handle('terminal:setDevMode', (_, enabled: boolean) => {
    terminalService.setDevMode(enabled)
  })

  ipcMain.handle('terminal:create', async (_, options) => {
    return terminalService.create(options)
  })

  ipcMain.handle('terminal:write', (_, id, data) => {
    return terminalService.write(id, data)
  })

  ipcMain.handle('terminal:resize', (_, id, cols, rows) => {
    return terminalService.resize(id, cols, rows)
  })

  ipcMain.handle('terminal:kill', (_, id) => {
    return terminalService.kill(id)
  })

  ipcMain.handle('menu:execute', (_, terminalId, command) => {
    return terminalService.executeCommand(terminalId, command)
  })
}
