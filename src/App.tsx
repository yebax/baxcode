import { useEffect, useState, useRef } from 'react'
import Sidebar from './components/Sidebar'
import TerminalPanel from './components/TerminalPanel'
import ConfigPanel from './components/ConfigPanel'
import HermesPanel from './components/HermesPanel'
import AlertModal from './components/AlertModal'
import InputDialog from './components/InputDialog'
import { useAppStore } from './store'
import { useTheme } from './theme'
import { useI18n } from './locales'

function App() {
  const { activePanel, setProjects, setActiveProject, setRoles, setSkills, setBackends, setActiveBackend, setToolBackend, setEnabledTools, setToolPermissions, setTeams, enabledTools } = useAppStore()
  const [showCloseModal, setShowCloseModal] = useState(false)
  const [closeModalData, setCloseModalData] = useState<{ toolName: string; projectName: string }[]>([])
  const pendingReply = useRef<((canClose: boolean) => void) | null>(null)

  // Load theme and locale from main process config file on startup
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await window.electronAPI?.userSettings?.getAll()
        if (settings) {
          if (settings.theme) useTheme.getState().setTheme(settings.theme)
          if (settings.locale) useI18n.getState().setLocale(settings.locale)
        }
      } catch (error) {
        console.error('Failed to load user settings:', error)
      }
    }
    loadSettings()
  }, [])

  useEffect(() => {
    const loadData = async () => {
      try {
        const projects = await window.electronAPI.project.getAll()
        const activeProject = await window.electronAPI.project.getActive()
        setProjects(projects)
        if (activeProject) {
          setActiveProject(activeProject.id)
        }
      } catch (error) {
        console.error('Failed to load projects:', error)
      }
      try {
        const teams = await window.electronAPI.team.getAll()
        setTeams(teams)
      } catch (error) {
        console.error('Failed to load teams:', error)
      }
      try {
        const roles = await window.electronAPI.role.getAll()
        setRoles(roles)
      } catch (error) {
        console.error('Failed to load roles:', error)
      }
      try {
        const skills = await window.electronAPI.skill.getAll()
        setSkills(skills)
      } catch (error) {
        console.error('Failed to load skills:', error)
      }
      try {
        const backends = await window.electronAPI.backend.getAll()
        setBackends(backends)
        const active = await window.electronAPI.backend.getActive()
        if (active) {
          setActiveBackend(active.id)
        }
        const map = await window.electronAPI.backend.getToolBackendMap()
        if (map) {
          Object.entries(map).forEach(([tool, id]) => {
            setToolBackend(tool, id)
          })
        }
      } catch (error) {
        console.error('Failed to load backends:', error)
      }
      try {
        const tools = await window.electronAPI.toolsConfig.getEnabled()
        setEnabledTools(tools)
        const permissions = await window.electronAPI.toolsConfig.getPermissions()
        setToolPermissions(permissions)
      } catch (error) {
        console.error('Failed to load tools config:', error)
      }
    }
    loadData()
  }, [setProjects, setActiveProject, setRoles, setSkills, setBackends, setActiveBackend, setToolBackend, setEnabledTools, setToolPermissions, setTeams])

  const getToolDisplayName = (toolType: string) => {
    switch (toolType) {
      case 'claude-code': return 'Claude Code'
      case 'codex': return 'Codex CLI'
      case 'kimi-cli': return 'Kimi Code'
      case 'gemini-cli': return 'Gemini CLI'
      case 'qwen-code': return 'Qwen Code'
      case 'shell': return 'Shell'
      default: return toolType
    }
  }

  // Warn before closing if there are active terminals
  useEffect(() => {
    const cleanup = window.electronAPI.app.onBeforeClose((reply) => {
      const state = useAppStore.getState()
      const running = state.terminals.filter((t) => t.status === 'running')
      if (running.length === 0) {
        reply(true)
        return
      }
      const data = running.map((t) => {
        const project = state.projects.find((p) => p.id === t.projectId)
        return {
          toolName: getToolDisplayName(t.toolType),
          projectName: project?.name || '未命名项目'
        }
      })
      pendingReply.current = reply
      setCloseModalData(data)
      setShowCloseModal(true)
    })
    return cleanup
  }, [])

  const handleCloseConfirm = (canClose: boolean) => {
    setShowCloseModal(false)
    if (pendingReply.current) {
      pendingReply.current(canClose)
      pendingReply.current = null
    }
  }

  return (
    <div className="app-container">
      <Sidebar />
      <main className="main-content">
        <div style={{ display: activePanel === 'terminal' ? 'flex' : 'none', flex: 1, flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
          <TerminalPanel visible={activePanel === 'terminal'} />
        </div>
        <div style={{ display: activePanel === 'config' ? 'flex' : 'none', flex: 1, flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
          <ConfigPanel />
        </div>
        {enabledTools.includes('hermes') && (
          <div style={{ display: activePanel === 'hermes' ? 'flex' : 'none', flex: 1, flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
            <HermesPanel visible={activePanel === 'hermes'} />
          </div>
        )}
      </main>

      {showCloseModal && (
        <div className="config-form-overlay">
          <div className="close-confirm-modal">
            <div className="close-confirm-icon">⚠</div>
            <h3 className="close-confirm-title">关闭客户端</h3>
            <p className="close-confirm-desc">以下窗口正在运行中，关闭客户端后窗口内容将会丢失：</p>
            <div className="close-confirm-list">
              {closeModalData.map((item, i) => (
                <div key={i} className="close-confirm-item">
                  <span className="close-confirm-tool">{item.toolName}</span>
                  <span className="close-confirm-project">{item.projectName}</span>
                </div>
              ))}
            </div>
            <div className="close-confirm-actions">
              <button className="cancel-btn" onClick={() => handleCloseConfirm(false)}>取消</button>
              <button className="save-btn" style={{ backgroundColor: 'var(--danger)' }} onClick={() => handleCloseConfirm(true)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      <AlertModal />
      <InputDialog />
    </div>
  )
}

export default App
