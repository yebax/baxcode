import { app } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'
import { platform, homedir } from 'os'
import { execSync } from 'child_process'
import { getAppDataPath } from './app-config'

function findGitBash(): string | null {
  const candidates = [
    join(homedir(), 'AppData', 'Local', 'Programs', 'Git', 'bin', 'bash.exe'),
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
    'D:\\Git\\bin\\bash.exe',
    'D:\\Git\\usr\\bin\\bash.exe',
    'C:\\Git\\bin\\bash.exe'
  ]
  // Also check PATH for git installation
  try {
    const gitPath = execSync('where git.exe', { encoding: 'utf-8', timeout: 3000 }).trim().split('\r\n')[0]
    if (gitPath) {
      const gitDir = join(gitPath, '..', '..')
      candidates.unshift(join(gitDir, 'bin', 'bash.exe'))
      candidates.unshift(join(gitDir, 'usr', 'bin', 'bash.exe'))
    }
  } catch { /* git not in PATH */ }

  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return null
}

interface CLITool {
  name: string
  packageName: string
  command: string
  altCommands?: string[]
  winCommand: string
  linuxCommand: string
  macCommand: string
  /** Relative path from cli-tools/<dir>/node_modules/<package>/ to the JS entry */
  entryPath?: string
  /** Subdirectory name under cli-tools/ (defaults to name) */
  toolDir?: string
}

const CLI_TOOLS: CLITool[] = [
  {
    name: 'claude-code',
    packageName: '@anthropic-ai/claude-code',
    command: 'claude',
    winCommand: 'claude.cmd',
    linuxCommand: 'claude',
    macCommand: 'claude'
  },
  {
    name: 'codex',
    packageName: '@openai/codex',
    command: 'codex',
    winCommand: 'codex.cmd',
    linuxCommand: 'codex',
    macCommand: 'codex',
    entryPath: 'bin/codex.js',
    toolDir: 'codex-cli'
  },
  {
    name: 'kimi-cli',
    packageName: '@moonshot-ai/kimi-code',
    command: 'kimi-cli',
    winCommand: 'kimi-cli.cmd',
    linuxCommand: 'kimi-cli',
    macCommand: 'kimi-cli',
    entryPath: 'dist/main.mjs',
    toolDir: 'kimi-code'
  },
  {
    name: 'gemini-cli',
    packageName: '@google/gemini-cli',
    command: 'gemini',
    winCommand: 'gemini.cmd',
    linuxCommand: 'gemini',
    macCommand: 'gemini',
    entryPath: 'bundle/gemini.js',
    toolDir: 'gemini-cli'
  },
  {
    name: 'qwen-code',
    packageName: '@qwen-code/qwen-code',
    command: 'qwen',
    winCommand: 'qwen.cmd',
    linuxCommand: 'qwen',
    macCommand: 'qwen',
    entryPath: 'cli.js',
    toolDir: 'qwen-code'
  },
  {
    name: 'codebuddy',
    packageName: '@tencent-ai/codebuddy-code',
    command: 'codebuddy',
    altCommands: ['cbc'],
    winCommand: 'codebuddy.cmd',
    linuxCommand: 'codebuddy',
    macCommand: 'codebuddy',
    entryPath: 'bin/codebuddy',
    toolDir: 'codebuddy-cli'
  },
  {
    name: 'hermes',
    packageName: 'hermes-agent',
    command: 'hermes',
    winCommand: 'hermes.cmd',
    linuxCommand: 'hermes',
    macCommand: 'hermes'
  },
  {
    name: 'opencode',
    packageName: 'opencode-ai',
    command: 'opencode',
    winCommand: 'opencode.exe',
    linuxCommand: 'opencode',
    macCommand: 'opencode'
  },
  {
    name: 'aoe-code',
    packageName: 'aoe-code',
    command: 'aoe-code',
    winCommand: 'aoe-code.exe',
    linuxCommand: 'aoe-code',
    macCommand: 'aoe-code'
  },
  {
    name: 'cline',
    packageName: 'cline',
    command: 'cline',
    winCommand: 'cline.cmd',
    linuxCommand: 'cline',
    macCommand: 'cline'
  },
  {
    name: 'mimo-code',
    packageName: '@mimo-ai/cli',
    command: 'mimo',
    winCommand: 'mimo.cmd',
    linuxCommand: 'mimo',
    macCommand: 'mimo',
    entryPath: 'bin/mimo',
    toolDir: 'mimo-code'
  },
  {
    name: 'ark-cli',
    packageName: '@volcengine/ark-cli',
    command: 'arkcli',
    winCommand: 'arkcli.cmd',
    linuxCommand: 'arkcli',
    macCommand: 'arkcli'
  }
]

class CLIToolsService {
  private cliToolsDir: string
  private currentPlatform: string

  constructor() {
    if (app.isPackaged) {
      // extraResources extracts to resources/ alongside the asar
      this.cliToolsDir = join(process.resourcesPath, 'cli-tools')
    } else {
      this.cliToolsDir = join(app.getAppPath(), 'cli-tools')
    }

    this.currentPlatform = platform()
  }

  private findInSystemPath(command: string): string | null {
    try {
      const cmd = this.currentPlatform === 'win32' ? 'where' : 'which'
      const result = execSync(`${cmd} ${command}`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] })
      const lines = result.trim().split(/\r?\n/).filter((line) => line.trim())
      // On Windows, 'where' may return multiple matches; pick the first one
      if (lines.length > 0) {
        const first = lines[0].trim()
        if (existsSync(first)) {
          return first
        }
      }
    } catch {
      // Command not found in PATH
    }
    return null
  }

  getToolPath(toolName: string): string | null {
    const tool = CLI_TOOLS.find((t) => t.name === toolName)
    if (!tool) return null

    // Determine the executable name based on platform
    let executable: string
    const altExecutables: string[] = []
    switch (this.currentPlatform) {
      case 'win32':
        executable = tool.winCommand
        altExecutables.push(`${tool.command}.exe`)
        for (const altCmd of (tool.altCommands || [])) {
          altExecutables.push(`${altCmd}.exe`)
        }
        {
          const shortName = tool.command.replace(/-(code|cli)$/, '')
          if (shortName !== tool.command) {
            altExecutables.push(`${shortName}.exe`)
          }
        }
        break
      case 'darwin':
        executable = tool.macCommand
        break
      default:
        executable = tool.linuxCommand
    }

    // Priority 1: bundled cli-tools directory (flat structure)
    const rootPath = join(this.cliToolsDir, executable)
    if (existsSync(rootPath)) {
      return rootPath
    }
    for (const alt of altExecutables) {
      const altRootPath = join(this.cliToolsDir, alt)
      if (existsSync(altRootPath)) {
        return altRootPath
      }
    }

    // Priority 2: bundled cli-tools subdirectory
    const toolDir = join(this.cliToolsDir, toolName)
    const directPath = join(toolDir, executable)
    if (existsSync(directPath)) {
      return directPath
    }
    for (const alt of altExecutables) {
      const altPath = join(toolDir, alt)
      if (existsSync(altPath)) {
        return altPath
      }
    }

    // Priority 3: npm-installed path (node_modules/.bin)
    const localBinPath = join(toolDir, 'node_modules', '.bin', executable)
    if (existsSync(localBinPath)) {
      return localBinPath
    }
    const binPath = join(toolDir, 'bin', executable)
    if (existsSync(binPath)) {
      return binPath
    }

    // Do NOT fall back to system PATH — always use bundled tools
    return null
  }

  /**
   * Get the JS entry file path for a tool (used to launch with node instead of .cmd scripts).
   * This avoids hardcoded absolute paths in .cmd files that break when installation path changes.
   */
  getToolEntry(toolName: string): string | null {
    const tool = CLI_TOOLS.find((t) => t.name === toolName)
    if (!tool || !tool.entryPath) return null

    const dirName = tool.toolDir || toolName
    const entryFile = join(this.cliToolsDir, dirName, 'node_modules', tool.packageName, tool.entryPath)
    if (existsSync(entryFile)) {
      return entryFile
    }
    return null
  }

  getToolEnvironment(toolName: string, backendConfig: {
    openaiBaseUrl: string
    anthropicBaseUrl: string
    apiKey: string
    proxyUrl?: string
  }): Record<string, string> {
    const env: Record<string, string> = {}
    const proxyUrl = backendConfig.proxyUrl || 'http://127.0.0.1:0'

    const apiKey = backendConfig.apiKey || 'sk-no-key-required'

    switch (toolName) {
      case 'claude-code': {
        // Route Anthropic protocol through the embedded proxy
        env.ANTHROPIC_BASE_URL = proxyUrl
        env.ANTHROPIC_API_KEY = apiKey
        env.ANTHROPIC_AUTH_TOKEN = apiKey
        env.CLAUDE_CONFIG_DIR = getAppDataPath('tools', 'claude')
        break
      }
      case 'codex': {
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl
        env.OPENAI_API_BASE = proxyUrl
        // Codex native binary uses CODEX_HOME as its config directory.
        // Keep CODEX_CONFIG_DIR for compatibility with older wrappers.
        const codexHome = getAppDataPath('tools', 'codex')
        env.CODEX_HOME = codexHome
        env.CODEX_CONFIG_DIR = codexHome
        break
      }
      case 'qwen-code': {
        // Qwen appends /chat/completions to OPENAI_BASE_URL directly, so keep /v1
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        env.QWEN_HOME = getAppDataPath('tools', 'qwen')
        break
      }
      case 'kimi-cli': {
        // Kimi Code uses OAuth login (/login command); still route API calls through proxy
        env.KIMI_BASE_URL = proxyUrl + '/v1'
        env.KIMI_API_KEY = apiKey
        env.KIMI_CODE_HOME = getAppDataPath('tools', 'kimi')
        env.NO_UPDATE = '1'
        env.KIMI_DISABLE_TELEMETRY = '1'
        if (platform() === 'win32') {
          const bashPath = findGitBash()
          if (bashPath) env.KIMI_SHELL_PATH = bashPath
        }
        break
      }
      case 'gemini-cli': {
        // Gemini native protocol is converted to OpenAI by the proxy
        env.GEMINI_API_KEY = apiKey
        env.GOOGLE_API_KEY = apiKey
        env.GOOGLE_GEMINI_BASE_URL = proxyUrl
        env.GEMINI_CONFIG_DIR = getAppDataPath('tools', 'gemini')
        break
      }
      case 'codebuddy': {
        // CodeBuddy may use OAuth; keep config dir isolated and provide OpenAI fallback
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        env.CODEBUDDY_CONFIG_DIR = getAppDataPath('tools', 'codebuddy')
        break
      }
      case 'hermes': {
        // Hermes reads OPENAI_API_KEY from env; config.yaml provides base_url + model
        env.HERMES_NO_ANALYTICS = '1'
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        // HERMES_HOME is set by the terminal service before spawn
        break
      }
      case 'opencode': {
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        env.OPENCODE_NO_UPDATE = '1'
        env.OPENCODE_CONFIG_DIR = getAppDataPath('tools', 'opencode')
        break
      }
      case 'aoe-code': {
        // AOE Code uses OpenAI-compatible API via its own env vars + settings.json
        env.AOE_HOME = getAppDataPath('tools', 'aoe')
        env.AOE_API_KEY = apiKey
        env.AOE_API_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        break
      }
      case 'cline': {
        env.ANTHROPIC_BASE_URL = proxyUrl
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        env.CLINE_DATA_DIR = getAppDataPath('tools', 'cline')
        env.CLINE_NO_AUTO_UPDATE = '1'
        env.CLINE_DISABLE_MIGRATION_NOTICE = '1'
        break
      }
      case 'mimo-code': {
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        env.MIMO_CONFIG_DIR = getAppDataPath('tools', 'mimo')
        break
      }
      case 'ark-cli': {
        env.OPENAI_API_KEY = apiKey
        env.OPENAI_BASE_URL = proxyUrl + '/v1'
        env.OPENAI_API_BASE = proxyUrl + '/v1'
        break
      }
      default:
        break
    }

    // Disable auto-update for all tools to prevent npm install prompts
    env.NO_UPDATE = env.NO_UPDATE || '1'
    env.DISABLE_AUTO_UPDATE = '1'
    env.NPM_CONFIG_UPDATE_NOTIFIER = 'false'

    return env
  }

  getToolInfo(toolName: string): CLITool | null {
    return CLI_TOOLS.find((t) => t.name === toolName) || null
  }

  getAllTools(): CLITool[] {
    return [...CLI_TOOLS]
  }

  isToolInstalled(toolName: string): boolean {
    const toolPath = this.getToolPath(toolName)
    // If it's a full path, check if it exists
    if (toolPath && toolPath.includes('/') || toolPath?.includes('\\')) {
      return existsSync(toolPath)
    }
    // If it's just a command name, we'll try to use it
    return true
  }

  getToolsDirectory(): string {
    return this.cliToolsDir
  }
}

export const cliToolsService = new CLIToolsService()
