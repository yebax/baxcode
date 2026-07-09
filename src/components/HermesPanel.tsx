import { useEffect, useRef, useState, useCallback } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Unicode11Addon } from '@xterm/addon-unicode11'
import { WebglAddon } from '@xterm/addon-webgl'
import '@xterm/xterm/css/xterm.css'
import { useAppStore } from '../store'
import { useTheme } from '../theme'
import { getTerminalTheme } from './TerminalPanel'
import { HERMES_AVATAR } from '../assets/icons'

// Compute the terminal size that matches the container so the underlying PTY
// can be spawned at the final size. This prevents Hermes' full-screen REPL
// from drawing its banner at the default 80 cols and then getting resized.
function computeTerminalSize(container: HTMLElement) {
  const style = getComputedStyle(container)
  const rect = container.getBoundingClientRect()
  const paddingLeft = parseFloat(style.paddingLeft) || 0
  const paddingRight = parseFloat(style.paddingRight) || 0
  const paddingTop = parseFloat(style.paddingTop) || 0
  const paddingBottom = parseFloat(style.paddingBottom) || 0

  const width = Math.max(0, rect.width - paddingLeft - paddingRight)
  const height = Math.max(0, rect.height - paddingTop - paddingBottom)

  const fontSize = 16
  const fontFamily = '"Cascadia Code", Consolas, "Microsoft YaHei", "PingFang SC", Monaco, "Courier New", monospace'

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return { cols: 80, rows: 30 }
  }

  ctx.font = `${fontSize}px ${fontFamily}`
  const charWidth = ctx.measureText('WWWWWWWWWW').width / 10
  const charHeight = fontSize * 1.2

  return {
    cols: Math.max(80, Math.floor(width / charWidth)),
    rows: Math.max(24, Math.floor(height / charHeight))
  }
}

function getHermesTheme(isLight: boolean) {
  const base = getTerminalTheme(isLight)
  return {
    ...base,
    background: isLight ? '#f0f4f8' : '#1a1a2e',
    foreground: isLight ? '#1a2332' : '#e0e0e0',
    cursor: isLight ? '#2563eb' : '#00d4aa',
    cursorAccent: isLight ? '#f0f4f8' : '#1a1a2e',
    selectionBackground: isLight ? '#bfdbfe' : '#264f78',
    selectionForeground: isLight ? '#1a2332' : '#ffffff',
    // Hermes uses yellow/bright yellow for its gold logo and borders
    yellow: isLight ? '#d97706' : '#ffd700',
    brightYellow: isLight ? '#f59e0b' : '#ffec8b'
  }
}

const HermesPanel = ({ visible }: { visible: boolean }) => {
  const { theme } = useTheme()
  const { projects, activeProjectId, enabledTools, toolPermissions } = useAppStore()
  const [hermesStatus, setHermesStatus] = useState<'checking' | 'not-installed' | 'ready' | 'running' | 'error'>('checking')
  const [statusMessage, setStatusMessage] = useState('')
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const terminalRef = useRef<HTMLDivElement>(null)
  const terminalRef_obj = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const ptyIdRef = useRef<string | null>(null)
  const startingRef = useRef(false)
  const hasLaunchedRef = useRef(false)

  const activeProject = activeProjectId ? projects.find((p) => p.id === activeProjectId) : null

  // Ref for status so IPC listeners can read it without re-registering
  const hermesStatusRef = useRef(hermesStatus)
  hermesStatusRef.current = hermesStatus

  // Cleanup helper — synchronous, fire-and-forget pty kill
  const cleanupTerminal = useCallback(() => {
    if (terminalRef_obj.current) {
      terminalRef_obj.current.dispose()
      terminalRef_obj.current = null
      fitAddonRef.current = null
    }
    if (ptyIdRef.current) {
      const id = ptyIdRef.current
      ptyIdRef.current = null
      window.electronAPI.terminal.kill(id).catch(() => {})
    }
  }, [])

  // Create and manage terminal — the single source of truth for starting
  const startHermes = useCallback(async (force = false) => {
    // Guard: prevent concurrent starts
    if (startingRef.current) return
    if (hermesStatusRef.current === 'not-installed') return
    if (!force && hermesStatusRef.current === 'running') return

    startingRef.current = true
    hasLaunchedRef.current = true
    cleanupTerminal()

    const initialSize = terminalRef.current
      ? computeTerminalSize(terminalRef.current)
      : { cols: 80, rows: 30 }

    const terminal = new Terminal({
      cols: initialSize.cols,
      rows: initialSize.rows,
      theme: getHermesTheme(theme === 'light'),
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

    // WebGL rendering for better performance (same as TerminalPanel)
    try {
      const webglAddon = new WebglAddon()
      terminal.loadAddon(webglAddon)
    } catch {
      // Fallback to canvas if WebGL not supported
    }

    // Clipboard: Ctrl+C copy when there is a selection
    terminal.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      try {
        const isCopy = (e.ctrlKey || e.metaKey) && (e.code === 'KeyC' || e.code === 'KeyInsert')
        const hasSelection = !!terminal.getSelection()
        if (isCopy && hasSelection) {
          window.electronAPI.clipboard?.writeText(terminal.getSelection())
          return false
        }
      } catch {}
      return true
    })

    terminalRef_obj.current = terminal
    fitAddonRef.current = fitAddon

    const ptyId = `hermes-${Date.now()}`
    ptyIdRef.current = ptyId

    try {
      const cwd = activeProject?.codeDir || projects[0]?.codeDir || '.'

      if (activeProject) {
        try {
          await window.electronAPI.hermes.initProjectShared(activeProject.codeDir, {
            id: activeProject.id,
            name: activeProject.name,
            codeDir: activeProject.codeDir,
            createdAt: activeProject.createdAt
          })
        } catch {}
      }

      const success = await window.electronAPI.terminal.create({
        id: ptyId,
        toolType: 'hermes',
        projectId: activeProject?.id || 'hermes-global',
        cwd,
        cols: initialSize.cols,
        rows: initialSize.rows,
        permission: toolPermissions['hermes'] ?? 'review'
      })

      if (!success) {
        terminal.writeln('Failed to start Hermes Agent')
        terminalRef_obj.current = null
        fitAddonRef.current = null
        ptyIdRef.current = null
        setHermesStatus('error')
        startingRef.current = false
        return
      }

      // Wire user input → pty
      terminal.onData((data) => {
        if (ptyIdRef.current) {
          window.electronAPI.terminal.write(ptyIdRef.current, data)
        }
      })

      terminal.onResize(({ cols, rows }) => {
        if (ptyIdRef.current) {
          window.electronAPI.terminal.resize(ptyIdRef.current, cols, rows)
        }
      })

      setHermesStatus('running')
    } catch (error) {
      console.error('Failed to start Hermes:', error)
      try {
        terminal.writeln(`Error: ${error}`)
      } catch {}
      terminalRef_obj.current = null
      fitAddonRef.current = null
      ptyIdRef.current = null
      setHermesStatus('error')
    } finally {
      startingRef.current = false
    }
  }, [activeProject, projects, cleanupTerminal])

  // Register terminal IPC listeners ONCE
  useEffect(() => {
    window.electronAPI.terminal.onData((terminalId: string, data: string) => {
      if (terminalId === ptyIdRef.current && terminalRef_obj.current) {
        terminalRef_obj.current.write(data)
      }
    })

    window.electronAPI.terminal.onExit((terminalId: string, code: number | undefined) => {
      if (terminalId !== ptyIdRef.current) return
      if (startingRef.current) return // ignore exit during restart
      if (terminalRef_obj.current) {
        terminalRef_obj.current.writeln(`\r\n[Hermes Agent exited with code ${code ?? 'unknown'}]`)
      }
      if (code === 0 || code == null) {
        setHermesStatus('ready')
      } else {
        setHermesStatus('error')
      }
      ptyIdRef.current = null
    })
  }, [])

  // Check hermes installation on mount
  useEffect(() => {
    const checkHermes = async () => {
      try {
        const installed = await window.electronAPI.hermes.isInstalled()
        if (installed) {
          setHermesStatus('ready')
          setStatusMessage('')
        } else {
          setHermesStatus('not-installed')
          setStatusMessage('Hermes Agent 未安装。请运行: pip install hermes-agent')
        }
      } catch {
        setHermesStatus('error')
        setStatusMessage('检查 Hermes 安装状态失败')
      }
    }
    checkHermes()
  }, [])

  // Auto-start when panel becomes visible and status is ready.
  useEffect(() => {
    if (visible && hermesStatus === 'ready' && !startingRef.current && !hasLaunchedRef.current) {
      startHermes()
    }
  }, [visible, hermesStatus, startHermes])

  // Update Hermes terminal theme when app theme changes
  useEffect(() => {
    const terminalTheme = getHermesTheme(theme === 'light')
    if (terminalRef_obj.current) {
      try {
        terminalRef_obj.current.options.theme = terminalTheme
      } catch {}
    }
  }, [theme])

  // Open terminal into container when status becomes 'running'.
  useEffect(() => {
    if (hermesStatus !== 'running') return
    const terminal = terminalRef_obj.current
    const container = terminalRef.current
    if (!terminal || !container) return

    container.innerHTML = ''
    terminal.open(container)

    // Fit to container. Because the PTY was already spawned at the computed
    // size, this should be a no-op; it only adjusts if something is slightly off.
    fitAddonRef.current?.fit()

    terminal.focus()

    // Right-click context menu (same as TerminalPanel)
    const handleContextMenu = (e: MouseEvent) => {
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
    }

    container.addEventListener('contextmenu', handleContextMenu)
    return () => {
      container.removeEventListener('contextmenu', handleContextMenu)
      const existing = container.querySelector('.xterm-context-menu')
      if (existing) existing.remove()
    }
  }, [hermesStatus])

  // Resize handler
  useEffect(() => {
    let resizeTimer: ReturnType<typeof setTimeout> | null = null
    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        const terminal = terminalRef_obj.current
        const fitAddon = fitAddonRef.current
        if (terminal?.element && fitAddon) {
          fitAddon.fit()
          if (ptyIdRef.current) {
            window.electronAPI.terminal.resize(ptyIdRef.current, terminal.cols, terminal.rows).catch(() => {})
          }
        }
      }, 100)
    }
    window.addEventListener('resize', handleResize)
    return () => {
      if (resizeTimer) clearTimeout(resizeTimer)
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (ptyIdRef.current) {
        window.electronAPI.terminal.kill(ptyIdRef.current).catch(() => {})
      }
      terminalRef_obj.current?.dispose()
    }
  }, [])

  // Restart: close the current Hermes terminal and spawn a brand new one.
  const handleRestart = useCallback(() => {
    setShowDropdown(false)
    startingRef.current = true
    cleanupTerminal()
    setHermesStatus('ready')
    setTimeout(() => {
      startHermes(true)
    }, 100)
  }, [cleanupTerminal, startHermes])

  // Reset hermes: clear Hermes home directory, close the terminal, then spawn
  // a fresh instance after a short delay.
  const handleReset = useCallback(async () => {
    setShowDropdown(false)
    try {
      const homeDir = await window.electronAPI.hermes.getHomeDir()
      if (!confirm(`确定要重置 Hermes 吗？这将清空 ${homeDir} 下的会话、记忆、报告等数据，但保留模型配置（config.yaml）。`)) return
      await window.electronAPI.hermes.resetConfig()
      startingRef.current = true
      cleanupTerminal()
      setHermesStatus('ready')
      setTimeout(() => {
        startHermes(true)
      }, 100)
    } catch (err) {
      console.error('Failed to reset hermes:', err)
      setHermesStatus('error')
    }
  }, [cleanupTerminal, startHermes])

  // Open current Hermes home directory in file explorer
  const handleShowHomeDir = useCallback(async () => {
    try {
      const homeDir = await window.electronAPI.hermes.getHomeDir()
      await window.electronAPI.project.openInExplorer(homeDir)
    } catch (err) {
      console.error('Failed to open Hermes home dir:', err)
    }
  }, [])

  // Initialize hermes shared directories for all projects
  const initAllProjectShared = useCallback(async () => {
    for (const project of projects) {
      try {
        await window.electronAPI.hermes.initProjectShared(project.codeDir, {
          id: project.id,
          name: project.name,
          codeDir: project.codeDir,
          createdAt: project.createdAt
        })
      } catch (err) {
        console.error(`Failed to init hermes shared for ${project.name}:`, err)
      }
    }
  }, [projects])

  // Sync all projects to hermes dashboard
  const handleSyncProjects = useCallback(async () => {
    try {
      await initAllProjectShared()
      const projectInfos = projects.map((p) => ({
        id: p.id,
        name: p.name,
        codeDir: p.codeDir,
        createdAt: p.createdAt
      }))
      await window.electronAPI.hermes.syncProjects(projectInfos)
      const dashboard = await window.electronAPI.hermes.generateDashboard(projectInfos)
      console.log('[HermesPanel] Dashboard generated:', dashboard.length, 'chars')
    } catch (err) {
      console.error('Failed to sync projects:', err)
    }
  }, [projects, initAllProjectShared])

  // Close dropdown on outside click
  useEffect(() => {
    if (!showDropdown) return
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showDropdown])

  const isHermesEnabled = enabledTools.includes('hermes')

  if (!isHermesEnabled) {
    return (
      <div className="hermes-panel-disabled">
        <div className="hermes-empty">
          <img className="hermes-empty-icon" src={HERMES_AVATAR} alt="Hermes" />
          <p>Hermes Agent 已禁用</p>
          <p className="hermes-empty-hint">请在 tools.json 中启用 hermes</p>
        </div>
      </div>
    )
  }

  return (
    <div className="hermes-panel" style={{ display: visible ? 'flex' : 'none' }}>
      {/* Hermes header bar */}
      <div className="hermes-header">
        <div className="hermes-header-left">
          <img className="hermes-logo" src={HERMES_AVATAR} alt="Hermes" />
          <span className="hermes-title">Hermes Agent</span>
          {hermesStatus === 'not-installed' && (
            <span className="hermes-badge error">未安装</span>
          )}
          {hermesStatus === 'ready' && (
            <span className="hermes-badge ready">启动中...</span>
          )}
          {hermesStatus === 'running' && (
            <span className="hermes-badge running">运行中</span>
          )}
          {hermesStatus === 'error' && (
            <span className="hermes-badge error">错误</span>
          )}
        </div>
        <div className="hermes-header-right">
          {hermesStatus === 'running' && (
            <button className="hermes-sync-btn" onClick={handleSyncProjects} title="同步项目状态到 Hermes">
              同步项目
            </button>
          )}
          {(hermesStatus === 'running' || hermesStatus === 'error') && (
            <button className="hermes-restart-btn" onClick={handleRestart} title="重启 Hermes Agent">
              重启
            </button>
          )}
          <button
            className="hermes-home-btn"
            onClick={handleShowHomeDir}
            title="查看 Hermes 主目录"
          >
            主目录
          </button>
          <div className="hermes-more-btn-wrapper" ref={dropdownRef}>
            <button
              className="hermes-more-btn"
              onClick={() => setShowDropdown((prev) => !prev)}
              title="更多操作"
            >
              ⋯
            </button>
            {showDropdown && (
              <div className="hermes-dropdown">
                <div className="hermes-dropdown-item danger" onClick={handleReset}>
                  重置 Hermes
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status message */}
      {statusMessage && (
        <div className="hermes-status-msg">
          {statusMessage}
          {hermesStatus === 'not-installed' && (
            <div className="hermes-install-hint">
              <code>pip install hermes-agent</code>
              <span> (需要 Python 3.12+)</span>
            </div>
          )}
        </div>
      )}

      {/* Loading animation while starting */}
      {(hermesStatus === 'ready' || hermesStatus === 'checking') && (
        <div className="hermes-loading">
          <div className="hermes-loading-content">
            <img className="hermes-loading-avatar" src={HERMES_AVATAR} alt="Hermes" />
            <div className="hermes-loading-text">Hermes Agent 启动中</div>
            <div className="hermes-loading-dots">
              <span className="dot"></span>
              <span className="dot"></span>
              <span className="dot"></span>
            </div>
          </div>
        </div>
      )}

      {/* Terminal container */}
      <div className="hermes-terminal" ref={terminalRef} />
    </div>
  )
}

export default HermesPanel
