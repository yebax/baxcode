import { useEffect, useRef, useState, useCallback } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Unicode11Addon } from '@xterm/addon-unicode11'
import { WebglAddon } from '@xterm/addon-webgl'
import '@xterm/xterm/css/xterm.css'
import { useAppStore } from '../store'
import { useI18n } from '../locales'
import { useTheme } from '../theme'
import { showAlert } from './AlertModal'
import ProjectInfoPanel from './ProjectInfoPanel'

const darkTerminalTheme = {
  background: '#1e1e1e',
  foreground: '#cccccc',
  cursor: '#ffffff',
  cursorAccent: '#1e1e1e',
  selectionBackground: '#264f78',
  selectionForeground: '#ffffff',
  black: '#000000',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  brightBlack: '#666666',
  brightRed: '#f14c4c',
  brightGreen: '#23d18b',
  brightYellow: '#f5f543',
  brightBlue: '#3b8eea',
  brightMagenta: '#d670d6',
  brightCyan: '#29b8db',
  brightWhite: '#ffffff'
}

const lightTerminalTheme = {
  background: '#f0f4f8',
  foreground: '#1a2332',
  cursor: '#2563eb',
  cursorAccent: '#f0f4f8',
  selectionBackground: '#bfdbfe',
  selectionForeground: '#1a2332',
  black: '#1a2332',
  red: '#dc2626',
  green: '#059669',
  yellow: '#d97706',
  blue: '#2563eb',
  magenta: '#7c3aed',
  cyan: '#0891b2',
  white: '#e2e8f0',
  brightBlack: '#64748b',
  brightRed: '#ef4444',
  brightGreen: '#10b981',
  brightYellow: '#f59e0b',
  brightBlue: '#3b82f6',
  brightMagenta: '#8b5cf6',
  brightCyan: '#06b6d4',
  brightWhite: '#ffffff'
}

export const getTerminalTheme = (isLight: boolean) => isLight ? lightTerminalTheme : darkTerminalTheme


interface TerminalTab {
  id: string
  title: string
  terminal: Terminal
  fitAddon: FitAddon
  container: HTMLDivElement
}

const safeFit = (fitAddon: FitAddon, terminal: Terminal): { cols: number; rows: number } => {
  try {
    // @ts-expect-error _isDisposed is an internal xterm.js property
    if (terminal._isDisposed) return { cols: 80, rows: 30 }
    fitAddon.fit()
    return { cols: terminal.cols, rows: terminal.rows }
  } catch {
    return { cols: 80, rows: 30 }
  }
}

const TerminalPanel = ({ visible }: { visible: boolean }) => {
  const { theme } = useTheme()
  const { terminals, activeTerminalId, setActiveTerminal, addTerminal, removeTerminal, updateTerminalStatus, projects, activeProjectId, enabledTools, pinnedTools, toolPermissions, togglePinnedTool, pendingInput, setPendingInput, pendingToolLaunch, setPendingToolLaunch, teams, activeTeamId, setActiveTeam, removeTeam } = useAppStore()
  const { t } = useI18n()
  const [tabs, setTabs] = useState<TerminalTab[]>([])
  const [showTeamDetail, setShowTeamDetail] = useState(false)
  const [showMoreTools, setShowMoreTools] = useState(false)
  const moreToolsRef = useRef<HTMLDivElement>(null)

  // Update existing terminal themes when app theme changes
  useEffect(() => {
    const terminalTheme = getTerminalTheme(theme === 'light')
    tabsRef.current.forEach((tab) => {
      try {
        tab.terminal.options.theme = terminalTheme
      } catch {
        // Ignore theme update errors
      }
    })
  }, [theme])

  // Close more-tools dropdown when clicking outside
  useEffect(() => {
    if (!showMoreTools) return
    const handleClick = (e: MouseEvent) => {
      if (moreToolsRef.current && !moreToolsRef.current.contains(e.target as Node)) {
        setShowMoreTools(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showMoreTools])

  const TOOL_DEFS = [
    { key: 'claude-code', label: '+ Claude' },
    { key: 'codex', label: '+ Codex' },
    { key: 'kimi-cli', label: '+ Kimi' },
    { key: 'gemini-cli', label: '+ Gemini' },
    { key: 'qwen-code', label: '+ Qwen' },
    { key: 'codebuddy', label: '+ CodeBuddy' },
    { key: 'opencode', label: '+ OpenCode' },
    { key: 'aoe-code', label: '+ AOE' },
    { key: 'cline', label: '+ Cline' },
    { key: 'mimo-code', label: '+ MiMo' },
    { key: 'ark-cli', label: '+ Ark' }
  ]

  const availableTools = TOOL_DEFS.filter((t) => enabledTools.includes(t.key))
  const pinned = availableTools.filter((t) => pinnedTools.includes(t.key))
  const terminalRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<TerminalTab[]>([])
  const handleCloseTabRef = useRef<(id: string) => void>(() => {})
  tabsRef.current = tabs

  const projectTeams = activeProjectId ? teams.filter((t) => t.projectId === activeProjectId) : []
  const activeTeam = projectTeams.find((t) => t.id === activeTeamId) || projectTeams[0]

  const createTerminal = useCallback(async (toolType: string, shellType?: string) => {
    let projectId = 'default'
    let cwd: string | undefined

    const activeProject = activeProjectId ? projects.find((p) => p.id === activeProjectId) : null

    // AI tools require an active project
    if (toolType !== 'shell' && !activeProject) {
      showAlert(t('project.messages.noProject'))
      return null
    }

    // Shell also binds to current project if available
    if (activeProject) {
      projectId = activeProject.id
      cwd = activeProject.codeDir
    }

    // Each AI tool can only have one window per project (team terminals exempt)
    if (toolType !== 'shell' && activeProject) {
      const existing = terminals.find(
        (term) => term.toolType === toolType && term.projectId === activeProject.id
          && !term.id.startsWith('team-')
      )
      if (existing) {
        setActiveTerminal(existing.id)
        return existing.id
      }
    }

    const terminal = new Terminal({
      theme: getTerminalTheme(theme === 'light'),
      fontSize: 16,
      fontFamily: '"Cascadia Code", Consolas, "Microsoft YaHei", "PingFang SC", Monaco, "Courier New", monospace',
      fontWeight: 'normal',
      fontWeightBold: 'bold',
      cursorBlink: true,
      cursorStyle: 'block',
      cursorWidth: 1,
      scrollback: 10000,
      smoothScrollDuration: 150,
      fastScrollModifier: 'shift',
      fastScrollSensitivity: 5,
      scrollSensitivity: 1,
      drawBoldTextInBrightColors: true,
      allowProposedApi: true,
      convertEol: false
    })

    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    terminal.loadAddon(new WebLinksAddon((_event, uri) => {
      window.electronAPI.shell.openExternal(uri)
    }))
    terminal.loadAddon(new Unicode11Addon())
    terminal.unicode.activeVersion = '11'

    // WebGL rendering for better performance
    try {
      const webglAddon = new WebglAddon()
      terminal.loadAddon(webglAddon)
    } catch {
      // Fallback to canvas if WebGL not supported
    }

    const container = document.createElement('div')
    container.style.width = '100%'
    container.style.height = '100%'
    container.style.display = 'none'
    terminal.open(container)

    // Clipboard: Ctrl+C copy (when selection exists)
    // Ctrl+V is handled by xterm.js natively to avoid double-paste
    terminal.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      try {
        const isCopy = (e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.code === 'KeyInsert')
        const hasSelection = !!terminal.getSelection()

        if (isCopy && hasSelection) {
          window.electronAPI.clipboard?.writeText(terminal.getSelection())
          return false
        }
      } catch {
        // Ignore clipboard errors
      }
      return true
    })

    // Right-click context menu
    container.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      const existing = container.querySelector('.xterm-context-menu')
      if (existing) existing.remove()

      const selection = terminal.getSelection()
      const rect = container.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      const menu = document.createElement('div')
      menu.className = 'xterm-context-menu'
      menu.style.cssText = `position:absolute;left:${x}px;top:${y}px;background:#2d2d2d;border:1px solid #555;border-radius:4px;padding:4px 0;z-index:1000;min-width:120px;box-shadow:0 4px 12px rgba(0,0,0,0.5);`

      const copyItem = document.createElement('div')
      copyItem.textContent = '复制'
      copyItem.style.cssText = `padding:6px 12px;cursor:${selection ? 'pointer' : 'default'};color:${selection ? '#ccc' : '#666'};font-size:13px;`
      copyItem.onclick = () => {
        try {
          const sel = terminal.getSelection()
          if (sel) window.electronAPI.clipboard?.writeText(sel)
        } catch {}
        menu.remove()
      }

      const pasteItem = document.createElement('div')
      pasteItem.textContent = '粘贴'
      pasteItem.style.cssText = 'padding:6px 12px;cursor:pointer;color:#ccc;font-size:13px;'
      pasteItem.onclick = () => {
        try {
          const text = window.electronAPI.clipboard?.readText()
          if (text) {
            const cleaned = text
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter((line) => line.length > 0)
              .join(' ')
            if (cleaned) terminal.paste(cleaned)
          }
        } catch {}
        menu.remove()
      }

      menu.appendChild(copyItem)
      menu.appendChild(pasteItem)
      container.appendChild(menu)

      const closeMenu = (ev: MouseEvent) => {
        if (menu.contains(ev.target as Node)) return
        menu.remove()
        document.removeEventListener('mousedown', closeMenu)
      }
      setTimeout(() => document.addEventListener('mousedown', closeMenu), 0)
    })

    const id = `terminal-${Date.now()}`
    const title = toolType === 'shell'
      ? (shellType === 'powershell' ? 'PowerShell' : shellType === 'git-bash' ? 'Git Bash' : t('terminal.shell'))
      : toolType
    const newTab: TerminalTab = {
      id,
      title: title,
      terminal,
      fitAddon,
      container
    }

    if (terminalRef.current) {
      terminalRef.current.appendChild(container)
    }

    setTabs((prev) => [...prev, newTab])
    addTerminal({
      id,
      toolType: toolType as any,
      projectId,
      role: 'coder',
      status: 'idle',
      createdAt: Date.now()
    })

    // Create real terminal process via IPC
    try {
      updateTerminalStatus(id, 'running')

      // Listen for terminal data from main process
      window.electronAPI.terminal.onData((terminalId: string, data: string) => {
        if (terminalId === id) {
          terminal.write(data)
        }
      })

      // Listen for terminal exit
      window.electronAPI.terminal.onExit((terminalId: string, code: number) => {
        if (terminalId === id) {
          terminal.writeln(`\r\n[Process exited with code ${code}]`)
          updateTerminalStatus(id, 'idle')
          // Auto-close the tab after a short delay if this is the last terminal for the project,
          // so the user is returned to the project info page instead of staying on a dead terminal.
          const currentTerminals = useAppStore.getState().terminals
          const projectTerminals = currentTerminals.filter((t) => t.projectId === projectId)
          if (projectTerminals.length <= 1) {
            setTimeout(() => handleCloseTabRef.current(id), 1500)
          }
        }
      })

      // Create the terminal process
      const success = await window.electronAPI.terminal.create({
        id,
        toolType,
        projectId,
        cwd,
        continueSession: toolType !== 'shell',
        shellType,
        permission: toolPermissions[toolType] ?? 'review'
      })

      if (!success) {
        terminal.writeln('Failed to create terminal process')
        updateTerminalStatus(id, 'error')
        return id
      }

      // Send user input to the terminal process
      terminal.onData((data) => {
        window.electronAPI.terminal.write(id, data)
      })

      // Handle terminal resize
      terminal.onResize(({ cols, rows }) => {
        window.electronAPI.terminal.resize(id, cols, rows)
      })

    } catch (error) {
      console.error('Failed to create terminal:', error)
      terminal.writeln(`Error: ${error}`)
      updateTerminalStatus(id, 'error')
    }

    // Auto-focus the terminal
    setTimeout(() => terminal.focus(), 100)

    return id
  }, [addTerminal, updateTerminalStatus, t, projects, activeProjectId, terminals, setActiveTerminal])

  // Auto-switch to project's terminal when active project changes
  useEffect(() => {
    const targetProjectId = activeProjectId || 'default'
    const projectTerminals = terminals.filter((t) => t.projectId === targetProjectId)
    if (projectTerminals.length > 0) {
      const currentActive = terminals.find((t) => t.id === activeTerminalId)
      if (!currentActive || currentActive.projectId !== targetProjectId) {
        setActiveTerminal(projectTerminals[projectTerminals.length - 1].id)
      }
    } else {
      setActiveTerminal(null)
    }
  }, [activeProjectId])

  // Switch terminal visibility
  useEffect(() => {
    tabs.forEach((tab) => {
      tab.container.style.display = tab.id === activeTerminalId ? 'block' : 'none'
    })
    if (activeTerminalId) {
      const activeTab = tabs.find((t) => t.id === activeTerminalId)
      if (activeTab) {
        setTimeout(() => {
          const { cols, rows } = safeFit(activeTab.fitAddon, activeTab.terminal)
          window.electronAPI.terminal.resize(activeTerminalId, cols, rows)
        }, 30)
      }
    }
  }, [activeTerminalId, tabs])

  // Re-fit active terminal when panel becomes visible
  useEffect(() => {
    if (visible && activeTerminalId) {
      const activeTab = tabs.find((t) => t.id === activeTerminalId)
      if (activeTab) {
        setTimeout(() => {
          const { cols, rows } = safeFit(activeTab.fitAddon, activeTab.terminal)
          window.electronAPI.terminal.resize(activeTerminalId, cols, rows)
        }, 50)
      }
    }
  }, [visible])

  useEffect(() => {
    let resizeTimer: ReturnType<typeof setTimeout> | null = null
    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        // Use tabsRef to get latest tabs
        const currentTabs = tabsRef.current
        const activeId = activeTerminalId
        if (!activeId) return
        const activeTab = currentTabs.find((t) => t.id === activeId)
        if (activeTab) {
          const { cols, rows } = safeFit(activeTab.fitAddon, activeTab.terminal)
          window.electronAPI.terminal.resize(activeId, cols, rows)
        }
      }, 100)
    }

    window.addEventListener('resize', handleResize)

    // Observe terminal container size changes
    let observer: ResizeObserver | null = null
    if (terminalRef.current) {
      observer = new ResizeObserver(() => handleResize())
      observer.observe(terminalRef.current)
    }

    return () => {
      if (resizeTimer) clearTimeout(resizeTimer)
      window.removeEventListener('resize', handleResize)
      observer?.disconnect()
    }
  }, [activeTerminalId])

  // Listen for sidebar launch-tool events
  useEffect(() => {
    const handleCreateTerminal = (e: Event) => {
      const toolType = (e as CustomEvent).detail as string
      if (toolType) {
        createTerminal(toolType)
      }
    }
    window.addEventListener('create-terminal', handleCreateTerminal)
    return () => window.removeEventListener('create-terminal', handleCreateTerminal)
  }, [createTerminal])

  // Listen for team terminal creation from main process (auto-launch)
  useEffect(() => {
    const cleanup = window.electronAPI.team.onTerminalCreated(({ terminalId, toolType, projectId }) => {
      // Check if tab already exists (use ref to avoid re-registration)
      if (tabsRef.current.find((t) => t.id === terminalId)) return

      const terminal = new Terminal({
        theme: getTerminalTheme(theme === 'light'),
        fontSize: 16,
        fontFamily: '"Cascadia Code", Consolas, "Microsoft YaHei", "PingFang SC", Monaco, "Courier New", monospace',
        cursorBlink: true, cursorStyle: 'block', scrollback: 10000,
        drawBoldTextInBrightColors: true, allowProposedApi: true
      })

      const fitAddon = new FitAddon()
      terminal.loadAddon(fitAddon)
      terminal.loadAddon(new WebLinksAddon((_e, uri) => window.electronAPI.shell.openExternal(uri)))
      terminal.loadAddon(new Unicode11Addon())
      terminal.unicode.activeVersion = '11'
      try { terminal.loadAddon(new WebglAddon()) } catch {}

      const container = document.createElement('div')
      container.style.width = '100%'
      container.style.height = '100%'
      container.style.display = 'none'
      terminal.open(container)

      if (terminalRef.current) {
        terminalRef.current.appendChild(container)
      }

      const title = toolType === 'shell' ? t('terminal.shell') : toolType
      const newTab: TerminalTab = { id: terminalId, title, terminal, fitAddon, container }

      setTabs((prev) => [...prev, newTab])
      addTerminal({
        id: terminalId, toolType: toolType as any, projectId,
        role: 'coder', status: 'running', createdAt: Date.now()
      })

      const removeOnData = window.electronAPI.terminal.onData((id: string, data: string) => {
        if (id === terminalId) terminal.write(data)
      })
      const removeOnExit = window.electronAPI.terminal.onExit((id: string, code: number) => {
        if (id === terminalId) {
          terminal.writeln(`\r\n[Process exited with code ${code}]`)
          updateTerminalStatus(terminalId, 'idle')
          const currentTerminals = useAppStore.getState().terminals
          const projectTerminals = currentTerminals.filter((t) => t.projectId === projectId)
          if (projectTerminals.length <= 1) {
            setTimeout(() => handleCloseTabRef.current(terminalId), 1500)
          }
        }
      })

      terminal.onData((data) => window.electronAPI.terminal.write(terminalId, data))
      terminal.onResize(({ cols, rows }) => window.electronAPI.terminal.resize(terminalId, cols, rows))

      // Store cleanup functions for IPC listeners
      const tabWithCleanup = newTab as any
      tabWithCleanup._removeOnData = removeOnData
      tabWithCleanup._removeOnExit = removeOnExit

      setActiveTerminal(terminalId)
    })
    return cleanup
  }, [addTerminal, updateTerminalStatus, setActiveTerminal, t])

  // Handle pending input from sidebar (e.g., role activation)
  useEffect(() => {
    if (pendingInput && pendingInput.terminalId && pendingInput.text) {
      const tab = tabs.find((t) => t.id === pendingInput.terminalId)
      if (tab) {
        // Paste the text into terminal (without sending Enter)
        tab.terminal.paste(pendingInput.text)
        // Focus the terminal
        tab.terminal.focus()
      }
      // Clear the pending input after pasting
      setPendingInput(null)
    }
  }, [pendingInput, tabs, setPendingInput])

  // Handle pending tool launch from ConfigPanel (OAuth buttons)
  useEffect(() => {
    if (pendingToolLaunch) {
      const toolType = pendingToolLaunch
      setPendingToolLaunch(null)
      // Delay slightly to ensure panel switch is complete
      setTimeout(() => {
        createTerminal(toolType)
      }, 100)
    }
  }, [pendingToolLaunch, setPendingToolLaunch, createTerminal])

  const handleCloseTab = useCallback((id: string) => {
    setTabs((prev) => {
      const tab = prev.find((t) => t.id === id)
      if (tab) {
        window.electronAPI.terminal.kill(id).catch(() => {})
        // Clean up IPC listeners to prevent memory leaks
        const tabAny = tab as any
        if (tabAny._removeOnData) tabAny._removeOnData()
        if (tabAny._removeOnExit) tabAny._removeOnExit()
        tab.terminal.dispose()
        tab.container.remove()
      }
      const remaining = prev.filter((t) => t.id !== id)
      // Switch to another visible tab if the closed one was active
      if (activeTerminalId === id && remaining.length > 0) {
        const session = terminals.find((s) => s.id === remaining[remaining.length - 1].id)
        if (session) {
          setActiveTerminal(session.id)
        }
      }
      return remaining
    })
    removeTerminal(id)
  }, [removeTerminal, activeTerminalId, terminals, setActiveTerminal])

  // Keep a mutable reference so callbacks registered before definition can use the latest version
  handleCloseTabRef.current = handleCloseTab

  const getToolName = (toolType: string, roleName?: string) => {
    let base = toolType
    switch (toolType) {
      case 'claude-code':
        base = t('terminal.claude')
        break
      case 'codex':
        base = t('terminal.codex')
        break
      case 'kimi-cli':
        base = t('terminal.kimi')
        break
      case 'gemini-cli':
        base = t('terminal.gemini')
        break
      case 'qwen-code':
        base = t('terminal.qwen')
        break
      case 'codebuddy':
        base = t('terminal.codebuddy')
        break
      case 'hermes':
        base = t('terminal.hermes')
        break
      case 'shell':
        base = t('terminal.shell')
        break
      case 'aoe-code':
        base = t('terminal.aoe')
        break
      case 'cline':
        base = t('terminal.cline')
        break
      case 'mimo-code':
        base = t('terminal.mimo')
        break
      default:
        base = toolType
    }
    return roleName ? `${base} · ${roleName}` : base
  }

  const visibleTabs = tabs.filter((tab) => {
    const session = terminals.find((t) => t.id === tab.id)
    return session?.projectId === (activeProjectId || 'default')
  })

  const hasProject = !!activeProjectId

  return (
    <div className="terminal-panel">
      <div className="terminal-tabs">
        <div className="tabs-actions">
          <div className="tabs-actions-left">
            {enabledTools.includes('shell') && (
              navigator.platform.startsWith('Win') ? (
                <>
                  <button
                    className={`new-tab-btn shell-btn ${!hasProject ? 'disabled' : ''}`}
                    onClick={() => hasProject && createTerminal('shell', 'powershell')}
                    title={hasProject ? 'PowerShell' : t('project.messages.noProject')}
                    disabled={!hasProject}
                  >
                    + PowerShell
                  </button>
                  <button
                    className={`new-tab-btn shell-btn ${!hasProject ? 'disabled' : ''}`}
                    onClick={() => hasProject && createTerminal('shell', 'git-bash')}
                    title={hasProject ? 'Git Bash' : t('project.messages.noProject')}
                    disabled={!hasProject}
                  >
                    + Git Bash
                  </button>
                </>
              ) : (
                <button
                  className={`new-tab-btn shell-btn ${!hasProject ? 'disabled' : ''}`}
                  onClick={() => hasProject && createTerminal('shell')}
                  title={hasProject ? t('terminal.shell') : t('project.messages.noProject')}
                  disabled={!hasProject}
                >
                  + {t('terminal.shell')}
                </button>
              )
            )}
          </div>
          <div className="tabs-actions-right">
            {pinned.map((tool) => (
              <button
                key={tool.key}
                className={`new-tab-btn ${!hasProject ? 'disabled' : ''}`}
                onClick={() => hasProject && createTerminal(tool.key)}
                title={hasProject ? t(`terminal.${tool.key === 'claude-code' ? 'claude' : tool.key === 'kimi-cli' ? 'kimi' : tool.key === 'gemini-cli' ? 'gemini' : tool.key === 'qwen-code' ? 'qwen' : tool.key === 'aoe-code' ? 'aoe' : tool.key === 'mimo-code' ? 'mimo' : tool.key}`) : t('project.messages.noProject')}
                disabled={!hasProject}
              >
                {tool.label}
              </button>
            ))}
            {availableTools.length > 0 && (
              <div className="more-tools-wrapper" ref={moreToolsRef}>
                <button
                  className={`new-tab-btn more-tools-btn ${!hasProject ? 'disabled' : ''}`}
                  onClick={() => setShowMoreTools(!showMoreTools)}
                  disabled={!hasProject}
                  title={t('terminal.moreTools') || '全部 AI 工具'}
                >
                  ···
                </button>
                {showMoreTools && (
                  <div className="more-tools-dropdown">
                    {availableTools.map((tool) => {
                      const isPinned = pinnedTools.includes(tool.key)
                      const pinnedCount = pinnedTools.length
                      const disableUnpin = isPinned && pinnedCount <= 1
                      const disablePin = !isPinned && pinnedCount >= 6
                      return (
                        <button
                          key={tool.key}
                          className={`more-tools-item ${disableUnpin || disablePin ? 'disabled' : ''}`}
                          onClick={() => {
                            if (disableUnpin || disablePin) return
                            togglePinnedTool(tool.key)
                          }}
                          title={
                            disableUnpin ? '至少保留一个固定工具' :
                            disablePin ? '最多固定6个工具' :
                            isPinned ? t('terminal.unpinTool') || '从导航栏取消固定' : t('terminal.pinTool') || '固定到导航栏'
                          }
                        >
                          <span className="more-tools-name">{tool.label.replace('+ ', '')}</span>
                          <span className={`more-tools-checkbox ${isPinned ? 'checked' : ''} ${disableUnpin || disablePin ? 'limit' : ''}`}>
                            <input
                              type="checkbox"
                              checked={isPinned}
                              readOnly
                              tabIndex={-1}
                            />
                            <span className="checkmark">{isPinned && '✓'}</span>
                          </span>
                        </button>
                      )
                    })}
                    <div className="more-tools-hint">
                      {t('terminal.pinHint') || '勾选即可固定到导航栏'}（最少1个，最多6个）
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {projectTeams.length > 0 && (
          <div className="team-bar">
            {projectTeams.map((team) => {
              const isActive = activeTeamId === team.id
              return (
                <div
                  key={team.id}
                  className={`team-bar-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTeam(isActive ? null : team.id)
                    setShowTeamDetail(!isActive)
                  }}
                >
                  <span className="team-bar-name">{team.name}</span>
                  <span className="team-bar-members">
                    {team.members.slice(0, 4).map((m) => (
                      <span key={m.roleId} className="team-bar-avatar" title={m.roleName}>{m.icon}</span>
                    ))}
                    {team.members.length > 4 && <span className="team-bar-more">+{team.members.length - 4}</span>}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        <div className="tabs-list">
          {visibleTabs.map((tab) => {
            const session = terminals.find((t) => t.id === tab.id)
            const roleName = session?.roleName
            return (
              <div
                key={tab.id}
                className={`tab ${activeTerminalId === tab.id ? 'active' : ''}`}
                onClick={() => { setActiveTerminal(tab.id); setTimeout(() => tab.terminal.focus(), 50) }}
              >
                <span className="tab-title">{getToolName(tab.title, roleName)}</span>
                <button
                  className="tab-close"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleCloseTab(tab.id)
                  }}
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>
      </div>
      {activeProjectId && <div style={{ display: activeTerminalId ? 'none' : 'contents' }}><ProjectInfoPanel projectId={activeProjectId} /></div>}
      <div className="terminal-container" ref={terminalRef} style={{ display: activeTerminalId ? undefined : 'none' }} />

      {/* Team detail modal */}
      {showTeamDetail && activeTeam && (
        <div className="config-form-overlay" onClick={() => setShowTeamDetail(false)}>
          <div className="team-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="team-detail-header">
              <h3 style={{ margin: 0 }}>{activeTeam.name}</h3>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>
              {activeTeam.description}
            </div>
            <div style={{ fontSize: 11, color: 'var(--accent-blue)', marginBottom: 12 }}>
              {activeTeam.mode === 'claude-agents' ? t('team.modeClaudeAgents') : `多终端协作 · ${activeTeam.toolType}`}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              {t('team.members')} ({activeTeam.members.length})
            </div>
            <div className="team-detail-members">
              {activeTeam.members.map((member) => (
                <div key={member.roleId} className="team-detail-member">
                  <span className="team-detail-member-icon">{member.icon}</span>
                  <span className="team-detail-member-name">{member.roleName}</span>
                </div>
              ))}
            </div>
            <div className="form-actions" style={{ marginTop: 16 }}>
              <button
                className="save-btn"
                onClick={async () => {
                  const success = await window.electronAPI.team.launch(activeTeam.id)
                  if (success) {
                    setShowTeamDetail(false)
                  }
                }}
              >
                {t('team.init') || '初始化'}
              </button>
              <button
                className="cancel-btn"
                style={{ color: '#e74c3c' }}
                onClick={async () => {
                  await window.electronAPI.team.dissolve(activeTeam.id)
                  removeTeam(activeTeam.id)
                  setShowTeamDetail(false)
                }}
              >
                {t('team.dissolve')}
              </button>
              <button className="cancel-btn" onClick={() => setShowTeamDetail(false)}>
                {t('common.close') || '关闭'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TerminalPanel
