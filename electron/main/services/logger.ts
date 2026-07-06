import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, appendFileSync } from 'fs'

let fileLoggingEnabled = false

// Keep references to the original console methods so we can patch the global
// ones without creating duplicate file writes.
const originalLog = console.log
const originalWarn = console.warn
const originalError = console.error

function getLogPath(): string {
  const date = new Date().toISOString().slice(0, 10)
  const logDir = join(app.getPath('userData'), 'logs')
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true })
  }
  return join(logDir, `app-${date}.log`)
}

function formatArgs(args: any[]): string {
  return args
    .map((arg) => {
      if (arg instanceof Error) {
        return `${arg.message}\n${arg.stack || ''}`
      }
      if (typeof arg === 'object') {
        try {
          return JSON.stringify(arg)
        } catch {
          return String(arg)
        }
      }
      return String(arg)
    })
    .join(' ')
}

function writeToFile(level: string, args: any[]): void {
  if (!fileLoggingEnabled) return
  try {
    const timestamp = new Date().toISOString()
    const message = formatArgs(args)
    appendFileSync(getLogPath(), `[${timestamp}] [${level}] ${message}\n`, 'utf-8')
  } catch (error) {
    // If file logging itself fails, we can't do much; at least don't crash.
  }
}

export const logger = {
  setFileLogging(enabled: boolean): void {
    fileLoggingEnabled = enabled
    originalLog(`[Logger] File logging ${enabled ? 'enabled' : 'disabled'}`)
  },

  info(...args: any[]): void {
    originalLog(...args)
    writeToFile('INFO', args)
  },

  warn(...args: any[]): void {
    originalWarn(...args)
    writeToFile('WARN', args)
  },

  error(...args: any[]): void {
    originalError(...args)
    writeToFile('ERROR', args)
  }
}

/**
 * Patch global console methods so that all logs (including from third-party
 * modules) are also written to the log file when file logging is enabled.
 */
export function patchConsole(): void {
  console.log = (...args: any[]) => {
    originalLog(...args)
    writeToFile('INFO', args)
  }

  console.warn = (...args: any[]) => {
    originalWarn(...args)
    writeToFile('WARN', args)
  }

  console.error = (...args: any[]) => {
    originalError(...args)
    writeToFile('ERROR', args)
  }
}

export function registerExceptionHandlers(): void {
  process.on('uncaughtException', (error) => {
    console.error('[ERROR] Uncaught exception:', error)
  })

  process.on('unhandledRejection', (reason) => {
    console.error('[ERROR] Unhandled rejection:', reason)
  })
}
