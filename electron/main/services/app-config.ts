import { app } from 'electron'
import { join } from 'path'
import { homedir } from 'os'

/**
 * Centralized app configuration.
 * All BaxCode data is unified under ~/.baxcode (production) or ~/.baxcode-dev (development)
 * This includes Electron's userData (cache, localStorage, etc.) and AI tool configs
 */

let _appName: string | null = null

export function getAppName(): string {
  if (!_appName) {
    _appName = app.isPackaged ? 'BaxCode' : 'BaxCode-dev'
  }
  return _appName
}

export function getAppDataPath(...segments: string[]): string {
  // Use ~/.baxcode for production, ~/.baxcode-dev for development
  const baseDir = app.isPackaged ? '.baxcode' : '.baxcode-dev'
  return join(homedir(), baseDir, ...segments)
}
