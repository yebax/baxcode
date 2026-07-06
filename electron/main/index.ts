import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { join } from 'path'
import { homedir } from 'os'
import { existsSync, mkdirSync } from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { registerBackendIPC, backendService } from './services/backend'
import { registerTerminalIPC, terminalService } from './services/terminal'
import { registerProjectIPC } from './services/project'
import { registerRoleIPC } from './services/role'
import { registerToolsConfigIPC, toolsConfigService } from './services/tools-config'
import { registerSkillIPC } from './services/skill'

// Unify all BaxCode data under ~/.baxcode (production) or ~/.baxcode-dev (development)
// This includes Electron's userData (cache, localStorage, etc.) and AI tool configs
// MUST be called before app.whenReady() and before any service uses app.getPath()
const baxcodeDir = join(homedir(), app.isPackaged ? '.baxcode' : '.baxcode-dev')
app.setPath('userData', baxcodeDir)

// Patch console as early as possible so all subsequent logs (including from
// services) are written to the log file once the user enables file logging.
patchConsole()
registerExceptionHandlers()
import { registerTeamIPC, teamService } from './services/team'
import { registerHermesIPC, hermesService } from './services/hermes'
import { registerWorkflowIPC } from './services/workflow'
import { registerLlmWikiIPC } from './services/llm-wiki'
import { registerStatsIPC, statsService } from './services/stats'
import { registerUserSettingsIPC } from './services/user-settings-ipc'
import { embeddedProxy } from './services/proxy'
import { cliToolsService } from './services/cli-tools'
import { patchConsole, registerExceptionHandlers, logger } from './services/logger'

let mainWindow: BrowserWindow | null = null
let forceClose = false

// Check if in development mode
const isDev = !app.isPackaged

console.log('ELECTRON_RENDERER_URL:', process.env['ELECTRON_RENDERER_URL'])
console.log('isDev:', isDev)
console.log('app.isPackaged:', app.isPackaged)

// Single instance lock — only enforce in production; dev mode allows parallel instances
if (app.isPackaged) {
  const gotTheLock = app.requestSingleInstanceLock()
  if (!gotTheLock) {
    app.quit()
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.focus()
      }
    })
  }
}

function createWindow() {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'icon.ico')
    : join(__dirname, '../../build/win/icon.ico')

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1000,
    minHeight: 700,
    icon: iconPath,
    title: app.isPackaged ? 'BaxCode' : 'BaxCode [开发模式]',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // Remove default menu bar
  Menu.setApplicationMenu(null)

  // Intercept close to check for active terminals
  mainWindow.on('close', (e) => {
    if (forceClose) return

    e.preventDefault()

    const requestId = uuidv4()
    mainWindow!.webContents.send('app:beforeClose', requestId)

    const doClose = () => {
      forceClose = true
      terminalService.killAll()
      mainWindow?.close()
    }

    const timeout = setTimeout(() => {
      // If renderer doesn't respond, allow close
      ipcMain.removeAllListeners('app:beforeClose:reply')
      doClose()
    }, 10000)

    ipcMain.once('app:beforeClose:reply', (_, replyId: string, canClose: boolean) => {
      if (replyId === requestId) {
        clearTimeout(timeout)
        if (canClose) {
          doClose()
        }
      }
    })
  })

  // Load the app
  const rendererUrl = process.env['ELECTRON_RENDERER_URL']
  if (rendererUrl) {
    mainWindow.loadURL(rendererUrl)
    mainWindow.webContents.openDevTools()
  } else {
    const indexPath = join(app.getAppPath(), 'dist', 'index.html')
    console.log('Loading production index.html from:', indexPath)
    mainWindow.loadFile(indexPath).catch((err) => {
      console.error('Failed to load index.html:', err)
    })
  }

  // Capture renderer-side warnings/errors so they are also written to the log
  // file when the user enables file logging for bug reporting.
  mainWindow.webContents.on('console-message', (_, level, message) => {
    if (level === 3) {
      logger.error(`[Renderer] ${message}`)
    } else if (level === 2) {
      logger.warn(`[Renderer] ${message}`)
    }
  })

  // Set window title (overrides HTML <title>)
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.setTitle(app.isPackaged ? 'BaxCode' : 'BaxCode [开发模式]')
  })
}

app.whenReady().then(async () => {
  // Initialize backend service (must be after app is ready for correct userData path)
  backendService.initialize()

  // Initialize Hermes service
  hermesService.initialize()

  // Initialize Stats service
  statsService.initialize()

  // Register IPC handlers
  registerBackendIPC()
  registerTerminalIPC()
  registerProjectIPC()
  registerRoleIPC()
  registerToolsConfigIPC()
  registerSkillIPC()
  registerTeamIPC()
  registerHermesIPC()
  registerWorkflowIPC()
  registerLlmWikiIPC()
  registerStatsIPC()
  registerUserSettingsIPC()

  // Load persisted teams from project .baxcode/team/ directories
  teamService.loadTeamsFromDisk()

  ipcMain.handle('shell:openExternal', (_, url: string) => {
    return shell.openExternal(url)
  })

  ipcMain.handle('app:getLogsPath', () => {
    const logsPath = join(app.getPath('userData'), 'logs')
    if (!existsSync(logsPath)) {
      mkdirSync(logsPath, { recursive: true })
    }
    return logsPath
  })

  ipcMain.handle('app:openLogs', async () => {
    const logsPath = join(app.getPath('userData'), 'logs')
    if (!existsSync(logsPath)) {
      mkdirSync(logsPath, { recursive: true })
    }
    const result = await shell.openPath(logsPath)
    return result === '' // empty string means success
  })

  // Start embedded proxy
  try {
    const proxyPort = await embeddedProxy.start()
    console.log(`Embedded proxy available at http://127.0.0.1:${proxyPort}`)
  } catch (error) {
    console.error('Failed to start embedded proxy:', error)
  }

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  // Cleanup all resources
  terminalService.killAll()
  embeddedProxy.stop()

  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  // Final safety net — ensure all terminal child processes are killed
  terminalService.killAll()
})
