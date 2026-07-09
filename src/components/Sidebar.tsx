import { useState, useEffect, useRef } from 'react'
import { useAppStore } from '../store'
import type { Project, Role } from '../store'
import { useI18n } from '../locales'
import LanguageSwitch from './LanguageSwitch'
import ThemeSwitch from './ThemeSwitch'
import { showAlert } from './AlertModal'
import { showInputDialog } from './InputDialog'
import SkillModal from './SkillModal'
import TeamCreateModal from './TeamCreateModal'
import WorkflowPanel from './WorkflowPanel'
import LlmWikiPanel from './LlmWikiPanel'
import { VSCODE_ICON, HERMES_AVATAR } from '../assets/icons'

function getProjectColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const hue = Math.abs(hash % 360)
  return `hsl(${hue}, 65%, 45%)`
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const bigint = parseInt(clean, 16)
  const r = (bigint >> 16) & 255
  const g = (bigint >> 8) & 255
  const b = bigint & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const Sidebar = () => {
  const {
    sidebarCollapsed,
    toggleSidebar,
    activePanel,
    setActivePanel,
    projects,
    activeProjectId,
    setActiveProject,
    addProject,
    deleteProject,
    updateProject,
    setProjects,
    terminals,
    activeTerminalId,
    setActiveTerminal,
    roles,
    activeRoleIds,
    setActiveRole,
    updateTerminalRoleName,
    setPendingInput,
    skills,
    wikiKnowledgeBases,
    workflows,
    setRoles,
    enabledTools,
    devMode,
    setDevMode,
    loadUserSettings
  } = useAppStore()
  const { t } = useI18n()
  const [showForm, setShowForm] = useState(false)

  // Load user settings from config file on mount
  useEffect(() => {
    loadUserSettings()
  }, [])

  // Sync developer mode toggle with the preload logging switch
  useEffect(() => {
    window.electronAPI.terminal.setDevMode(devMode)
  }, [devMode])

  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [formName, setFormName] = useState('')
  const [formPath, setFormPath] = useState('')
  const [formColor, setFormColor] = useState('')
  const [showRoleModal, setShowRoleModal] = useState(false)
  const [showAdvancedModal, setShowAdvancedModal] = useState(false)
  const [showRoleDetail, setShowRoleDetail] = useState(false)
  const [detailRole, setDetailRole] = useState<Role | null>(null)
  const [profileHtml, setProfileHtml] = useState('')
  const [showAbout, setShowAbout] = useState(false)
  const [showChangelog, setShowChangelog] = useState(false)
  const [openMenuProjectId, setOpenMenuProjectId] = useState<string | null>(null)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 })
  const [showSkillModal, setShowSkillModal] = useState(false)
  const [skillModalRoleId, setSkillModalRoleId] = useState<string | undefined>(undefined)
  const [showTeamCreateModal, setShowTeamCreateModal] = useState(false)
  const [showWorkflowPanel, setShowWorkflowPanel] = useState(false)
  const [showLlmWikiPanel, setShowLlmWikiPanel] = useState(false)
  const [wikiPanelReadOnly, setWikiPanelReadOnly] = useState(false)
  const [wikiPanelFilterIds, setWikiPanelFilterIds] = useState<string[]>([])
  const [workflowPanelReadOnly, setWorkflowPanelReadOnly] = useState(false)
  const [workflowPanelFilterIds, setWorkflowPanelFilterIds] = useState<string[]>([])
  const [roleTab, setRoleTab] = useState<'system' | 'custom'>('system')
  const [systemRoleVisibleRows, setSystemRoleVisibleRows] = useState(4)
  const [showCreateRoleForm, setShowCreateRoleForm] = useState(false)
  const [newRoleId, setNewRoleId] = useState('')
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleIcon, setNewRoleIcon] = useState('')
  const [newRoleIconBg, setNewRoleIconBg] = useState('')
  const [newRolePrompt, setNewRolePrompt] = useState('')
  const [newRoleProfile, setNewRoleProfile] = useState('')
  const [newRoleSkills, setNewRoleSkills] = useState<string[]>([])
  const [newRoleWikiIds, setNewRoleWikiIds] = useState<string[]>([])
  const [newRoleWorkflowIds, setNewRoleWorkflowIds] = useState<string[]>([])
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null)
  const [skillSelectionOpen, setSkillSelectionOpen] = useState(false)
  const [wikiSelectionOpen, setWikiSelectionOpen] = useState(false)
  const [workflowSelectionOpen, setWorkflowSelectionOpen] = useState(false)
  const [lastModifiedMap, setLastModifiedMap] = useState<Record<string, number>>({})
  const [roleManageMode, setRoleManageMode] = useState(false)
  const [roleManageSelected, setRoleManageSelected] = useState<Set<string>>(new Set())
  const [hoveredRoleId, setHoveredRoleId] = useState<string | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenMenuProjectId(null)
      }
    }

    if (openMenuProjectId) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [openMenuProjectId])

  // Fetch last modified times for all projects
  useEffect(() => {
    const fetchLastModified = async () => {
      const map: Record<string, number> = {}
      for (const project of projects) {
        try {
          const mtime = await window.electronAPI.project.getLastModified(project.codeDir)
          map[project.id] = mtime
        } catch {
          map[project.id] = 0
        }
      }
      setLastModifiedMap(map)
    }
    if (projects.length > 0) {
      fetchLastModified()
    }
  }, [projects])

  const presetColors = [
    '#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db',
    '#9b59b6', '#e91e63', '#607d8b', '#795548', '#ff6b6b', '#ffa502',
    '#ff4757', '#ff6348', '#eccc68', '#2ed573', '#1e90ff', '#a55eea'
  ]

  const formatTime = (timestamp: number): string => {
    if (!timestamp) return ''
    const date = new Date(timestamp)
    const now = new Date()
    const isToday = date.toDateString() === now.toDateString()

    const pad = (n: number) => n.toString().padStart(2, '0')
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`

    if (isToday) return `今天 ${time}`

    const yesterday = new Date(now)
    yesterday.setDate(yesterday.getDate() - 1)
    if (date.toDateString() === yesterday.toDateString()) return `昨天 ${time}`

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`
  }

  // Simple markdown to HTML for profile display
  const renderMarkdown = (md: string): string => {
    let html = md
      // Escape HTML
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      // Bold
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      // Italic
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      // Headings
      .replace(/^### (.+)$/gm, '<h4>$1</h4>')
      .replace(/^## (.+)$/gm, '<h3>$1</h3>')
      .replace(/^# (.+)$/gm, '<h3>$1</h3>')
      // Unordered lists
      .replace(/^[*-] (.+)$/gm, '<li>$1</li>')
      // Ordered lists
      .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
      // Wrap consecutive <li> in <ul>
      .replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>')
      // Double newlines to paragraphs
      .replace(/\n\n+/g, '</p><p>')
      // Single newlines to <br>
      .replace(/\n/g, '<br>')
    html = '<p>' + html + '</p>'
    // Clean empty paragraphs
    html = html.replace(/<p><\/p>/g, '')
    html = html.replace(/<p><br><\/p>/g, '')
    return html
  }
  const openCreateForm = () => {
    setEditingProject(null)
    setFormName('')
    setFormPath('')
    setFormColor('')
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingProject(null)
    setFormName('')
    setFormPath('')
    setFormColor('')
  }

  const activeTerminal = terminals.find((term) => term.id === activeTerminalId)
  const activeToolType = activeTerminal?.toolType
  const isAITool = activeToolType && activeToolType !== 'shell'
  const currentRoleId = activeProjectId ? activeRoleIds[activeProjectId] : null

  const handleSelectDirectory = async () => {
    const path = await window.electronAPI.project.selectDirectory()
    if (path) {
      setFormPath(path)
    }
  }

  const handleSubmitForm = async () => {
    if (editingProject) {
      // Edit existing project
      try {
        const updated = await window.electronAPI.project.update(editingProject.id, {
          name: formName.trim(),
          color: formColor
        })
        if (updated) {
          updateProject(editingProject.id, {
            name: formName.trim(),
            color: formColor
          })
        }
        closeForm()
      } catch (error) {
        console.error('Failed to update project:', error)
      }
      return
    }

    // Create new project
    if (!formName.trim() || !formPath) return

    // Check if project with same path already exists
    const existingProject = projects.find((p) => p.codeDir === formPath)
    if (existingProject) {
      showAlert(`该路径已被项目「${existingProject.name}」使用，请选择其他目录`)
      return
    }

    try {
      const project = await window.electronAPI.project.create({
        name: formName.trim(),
        codeDir: formPath,
        color: formColor,
        roles: {},
        cleanupPolicy: 'permanent'
      })
      addProject(project)
      setActiveProject(project.id)
      setActivePanel('terminal')
      closeForm()
    } catch (error) {
      console.error('Failed to create project:', error)
      showAlert(t('project.messages.createFailed') || 'Failed to create project')
    }
  }

  const handleProjectClick = (projectId: string) => {
    setActiveProject(projectId)
    setActivePanel('terminal')
  }

  const handleHermesClick = () => {
    if (activePanel === 'hermes') {
      setActivePanel('terminal')
    } else {
      setActiveProject(null)
      setActivePanel('hermes')
    }
  }

  const handleRenameProject = (project: Project) => {
    showInputDialog({
      title: t('project.rename'),
      message: t('projectInfo.enterNewName'),
      defaultValue: project.name,
      placeholder: t('projectInfo.projectNamePlaceholder'),
      onConfirm: async (newName) => {
        try {
          await updateProject(project.id, { name: newName })
        } catch (error) {
          console.error('Failed to rename project:', error)
        }
      }
    })
  }

  const handleDeleteProject = async (projectId: string) => {
    if (!confirm(t('project.messages.deleteConfirm'))) return
    try {
      await window.electronAPI.project.delete(projectId, false)
      deleteProject(projectId)
      const remaining = await window.electronAPI.project.getAll()
      const active = await window.electronAPI.project.getActive()
      setProjects(remaining)
      setActiveProject(active ? active.id : null)
    } catch (error) {
      console.error('Failed to delete project:', error)
    }
  }

  const handleChangeColor = async (projectId: string, color: string) => {
    try {
      const updated = await window.electronAPI.project.update(projectId, { color })
      if (updated) {
        updateProject(projectId, { color })
      }
    } catch (error) {
      console.error('Failed to change project color:', error)
    }
  }

  const handleOpenInExplorer = async (path: string) => {
    try {
      await window.electronAPI.project.openInExplorer(path)
    } catch (error) {
      console.error('Failed to open explorer:', error)
    }
    setOpenMenuProjectId(null)
  }

  const handleOpenInVSCode = async (path: string) => {
    try {
      await window.electronAPI.project.openInVSCode(path)
    } catch (error) {
      console.error('Failed to open VSCode:', error)
    }
    setOpenMenuProjectId(null)
  }

  const builtinRoles = roles.filter((r) => r.isBuiltin)
  const visibleBuiltinRoles = builtinRoles.slice(0, systemRoleVisibleRows * 5)
  const customRolesList = roles.filter((r) => !r.isBuiltin)

  const handleSaveRole = async () => {
    if (!newRoleName.trim() || !newRolePrompt.trim()) {
      showAlert(t('roles.createError') || '请填写角色名称和系统提示词')
      return
    }

    if (!editingRoleId) {
      if (!newRoleId.trim()) {
        showAlert(t('roles.createError') || '请填写角色ID、名称和系统提示词')
        return
      }
      const roleIdPattern = /^[a-zA-Z][a-zA-Z0-9_-]*$/
      if (!roleIdPattern.test(newRoleId.trim())) {
        showAlert(t('roles.roleIdInvalid') || '角色ID格式不正确，只能使用英文、数字、下划线和横线，且必须以字母开头')
        return
      }
    }

    try {
      let result: Role | null = null
      if (editingRoleId) {
        result = await window.electronAPI.role.updateCustom(editingRoleId, {
          name: newRoleName.trim(),
          icon: newRoleIcon.trim() || '🤖',
          iconBg: newRoleIconBg.trim(),
          systemPrompt: newRolePrompt,
          profile: newRoleProfile,
          skills: newRoleSkills,
          wikiIds: newRoleWikiIds,
          workflowIds: newRoleWorkflowIds
        })
      } else {
        result = await window.electronAPI.role.createCustom(
          newRoleId.trim(), newRoleName.trim(), newRoleIcon.trim() || '🤖', newRoleIconBg.trim(), newRolePrompt, newRoleProfile, newRoleSkills, newRoleWikiIds, newRoleWorkflowIds
        )
      }
      if (result) {
        const all = await window.electronAPI.role.getAll()
        setRoles(all)
        setShowCreateRoleForm(false)
        resetCreateRoleForm()
        setRoleTab('custom')
      } else {
        showAlert(editingRoleId ? (t('roles.editFailed') || '编辑失败') : (t('roles.createFailed') || '创建失败，ID可能已存在'))
      }
    } catch {
      showAlert(editingRoleId ? (t('roles.editFailed') || '编辑失败') : (t('roles.createFailed') || '创建失败'))
    }
  }

  const resetCreateRoleForm = () => {
    setNewRoleId('')
    setNewRoleName('')
    setNewRoleIcon('')
    setNewRoleIconBg('')
    setNewRolePrompt('')
    setNewRoleProfile('')
    setNewRoleSkills([])
    setNewRoleWikiIds([])
    setNewRoleWorkflowIds([])
    setEditingRoleId(null)
  }

  const handleImportRole = async () => {
    try {
      const role = await window.electronAPI.role.importFromZip()
      if (role) {
        const all = await window.electronAPI.role.getAll()
        setRoles(all)
        setRoleTab('custom')
        showAlert((t('roles.importSuccess') || '角色导入成功') + `: ${role.name}`)
      }
    } catch {
      showAlert(t('roles.importFailed') || '角色导入失败')
    }
  }

  const handleStartEditRole = async (role: Role) => {
    setEditingRoleId(role.id)
    setNewRoleId(role.id)
    setNewRoleName(role.name)
    setNewRoleIcon(role.icon)
    setNewRoleIconBg(role.iconBg || '')
    setNewRoleSkills(role.skills || [])
    setNewRoleWikiIds(role.wikiIds || [])
    setNewRoleWorkflowIds(role.workflowIds || [])
    try {
      const systemPrompt = await window.electronAPI.role.getPromptForAny(role.id)
      const profile = await window.electronAPI.role.getProfileForAny(role.id)
      setNewRolePrompt(systemPrompt)
      setNewRoleProfile(profile === systemPrompt ? '' : profile)
    } catch {
      setNewRolePrompt('')
      setNewRoleProfile('')
    }
    setShowRoleDetail(false)
    setShowCreateRoleForm(true)
  }

  const handleExportRole = async (roleId: string) => {
    try {
      const path = await window.electronAPI.role.exportCustom(roleId)
      if (path) {
        showAlert((t('roles.exportSuccess') || '角色已导出') + `: ${path}`)
      }
    } catch {
      showAlert(t('roles.exportFailed') || '角色导出失败')
    }
  }

  const handleDeleteSelectedRoles = async () => {
    if (roleManageSelected.size === 0) return
    for (const id of roleManageSelected) {
      await window.electronAPI.role.deleteCustom(id)
    }
    const all = await window.electronAPI.role.getAll()
    setRoles(all)
    setRoleManageSelected(new Set())
    setRoleManageMode(false)
  }

  return (
    <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-header">
        {!sidebarCollapsed && (
          <div className="logo">
            <h1>{t('app.title')}</h1>
          </div>
        )}
        <div className="header-actions">
          <button className="toggle-btn" onClick={toggleSidebar} title={sidebarCollapsed ? '展开' : '收起'}>
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>
      </div>

      {/* Hermes Agent button - standalone entry */}
      {enabledTools.includes('hermes') && (
        <div className="sidebar-hermes-entry">
          <button
            className={`hermes-entry-btn ${activePanel === 'hermes' ? 'active' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}
            onClick={handleHermesClick}
            title="Hermes Agent"
          >
            <img className="hermes-entry-icon" src={HERMES_AVATAR} alt="Hermes" />
            {!sidebarCollapsed && <span className="hermes-entry-label">Hermes Agent</span>}
          </button>
        </div>
      )}

      {/* Create project button - only when expanded */}
      {!sidebarCollapsed && (
        <div className="sidebar-create">
          <button
            className="create-project-btn"
            data-testid="create-project-btn"
            onClick={openCreateForm}
          >
            + {t('project.create')}
          </button>
        </div>
      )}

      <div className="nav-divider" />

      {/* Project list - always visible, even when collapsed */}
      <div className="project-list">
        {[...projects].sort((a, b) => {
          // Pinned projects first
          if (a.pinned && !b.pinned) return -1
          if (!a.pinned && b.pinned) return 1
          // Then by file modification time
          return (lastModifiedMap[b.id] || 0) - (lastModifiedMap[a.id] || 0)
        }).map((project) => (
          <div
            key={project.id}
            className={`project-item ${activeProjectId === project.id ? 'active' : ''} ${project.pinned ? 'pinned' : ''}`}
            onClick={() => handleProjectClick(project.id)}
            onMouseLeave={() => {
              // Close dropdown when mouse leaves the project item
              if (openMenuProjectId === project.id) {
                setOpenMenuProjectId(null)
              }
            }}
            title={project.name}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleProjectClick(project.id) }}
          >
            <span
              className="project-avatar"
              style={{ backgroundColor: project.color || getProjectColor(project.name) }}
            >
              {sidebarCollapsed
                ? project.name.slice(0, 2)
                : project.name.charAt(0).toUpperCase()}
            </span>
            {!sidebarCollapsed && (
              <>
                <div className="project-info">
                  <span className="project-name">
                    {project.pinned && <span className="project-pin-icon">📌</span>}
                    {project.name}
                    {project.status && (
                      <span className="project-status-icon" title={
                        project.status === 'active' ? t('project.statusActive') :
                        project.status === 'paused' ? t('project.statusPaused') :
                        project.status === 'completed' ? t('project.statusCompleted') : t('project.statusArchived')
                      }>
                        {project.status === 'active' ? '⭐' :
                         project.status === 'paused' ? '🚩' :
                         project.status === 'completed' ? '✅' : '📦'}
                      </span>
                    )}
                  </span>
                  <span className="project-path">{project.codeDir}</span>
                  {lastModifiedMap[project.id] > 0 && (
                    <span className="project-time">{formatTime(lastModifiedMap[project.id])}</span>
                  )}
                </div>
                <div className="project-actions" ref={openMenuProjectId === project.id ? dropdownRef : undefined}>
                  <button
                    className="project-menu-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (openMenuProjectId === project.id) {
                        setOpenMenuProjectId(null)
                      } else {
                        const rect = e.currentTarget.getBoundingClientRect()
                        const spaceBelow = window.innerHeight - rect.bottom
                        const spaceAbove = rect.top
                        const dropdownHeight = 320
                        let top: number
                        if (spaceBelow >= dropdownHeight) {
                          top = rect.bottom + 4
                        } else if (spaceAbove >= dropdownHeight) {
                          top = rect.top - dropdownHeight - 4
                        } else {
                          top = Math.max(8, window.innerHeight - dropdownHeight - 8)
                        }
                        setDropdownPos({
                          top,
                          right: window.innerWidth - rect.right + 10
                        })
                        setOpenMenuProjectId(project.id)
                      }
                    }}
                    title="更多"
                  >
                    ⋮
                  </button>
                  {openMenuProjectId === project.id && (
                    <div className="project-dropdown" style={{ position: 'fixed', top: dropdownPos.top, right: dropdownPos.right }}>
                      <div className="dropdown-section">
                        <span className="dropdown-label">{t('project.colorLabel')}</span>
                        <div className="dropdown-colors">
                          {presetColors.map((color) => (
                            <button
                              key={color}
                              className="dropdown-color-dot"
                              style={{ backgroundColor: color, border: project.color === color ? '2px solid #fff' : '2px solid transparent' }}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleChangeColor(project.id, color)
                              }}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="dropdown-divider" />
                      <button
                        className="dropdown-item"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenInExplorer(project.codeDir)
                        }}
                      >
                        <span className="dropdown-item-icon">📂</span>
                        {t('project.openExplorer')}
                      </button>
                      <button
                        className="dropdown-item"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenInVSCode(project.codeDir)
                        }}
                      >
                        <span className="dropdown-item-icon">
                          <img src={VSCODE_ICON} alt="VSCode" style={{ width: 14, height: 14, verticalAlign: 'middle' }} />
                        </span>
                        {t('project.openVSCode')}
                      </button>
                      <div className="dropdown-divider" />
                      <button
                        className={`dropdown-item ${project.pinned ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          updateProject(project.id, { pinned: !project.pinned })
                        }}
                      >
                        <span className="dropdown-item-icon">{project.pinned ? '📌' : '📍'}</span>
                        {project.pinned ? t('project.unpin') : t('project.pin')}
                      </button>
                      <div className="dropdown-divider" />
                      <div className="dropdown-section">
                        <span className="dropdown-label">{t('project.statusLabel')}</span>
                        <div className="dropdown-status-row">
                          {[
                            { value: 'active', icon: '⭐', label: t('project.statusActive') },
                            { value: 'paused', icon: '🚩', label: t('project.statusPaused') },
                            { value: 'completed', icon: '✅', label: t('project.statusCompleted') },
                            { value: 'archived', icon: '📦', label: t('project.statusArchived') }
                          ].map((s) => (
                            <button
                              key={s.value}
                              className={`status-chip ${project.status === s.value ? 'active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                updateProject(project.id, { status: project.status === s.value ? undefined : s.value as any })
                              }}
                              title={s.label}
                            >
                              <span>{s.icon}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="dropdown-divider" />
                      <button
                        className="dropdown-item"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenuProjectId(null)
                          handleRenameProject(project)
                        }}
                      >
                        <span className="dropdown-item-icon">✏️</span>
                        {t('project.rename')}
                      </button>
                      <button
                        className="dropdown-item"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenuProjectId(null)
                          setActiveProject(project.id)
                          setActiveTerminal(null)
                          setActivePanel('terminal')
                        }}
                      >
                        <span className="dropdown-item-icon">ℹ️</span>
                        {t('project.info')}
                      </button>
                      <button
                        className="dropdown-item danger"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenuProjectId(null)
                          handleDeleteProject(project.id)
                        }}
                      >
                        <span className="dropdown-item-icon">✕</span>
                        删除项目
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        {projects.length === 0 && !sidebarCollapsed && (
          <div className="project-empty">{t('project.messages.noProject')}</div>
        )}
      </div>

      {/* Agent Roles button */}
      {!sidebarCollapsed && roles.length > 0 && (
        <>
          <div className="nav-divider" />
          <div className="agent-roles-menu">
            <button
              className="agent-roles-header"
              onClick={() => setShowRoleModal(true)}
            >
              <div className="agent-roles-title">
                <span className="agent-roles-icon">👤</span>
                <span className="agent-roles-name">{t('roles.title')}</span>
              </div>
            </button>
          </div>
        </>
      )}

      {/* Advanced Features */}
      {!sidebarCollapsed && (
        <>
          <div className="nav-divider" />
          <div className="advanced-features">
            <button
              className="advanced-features-header"
              onClick={() => setShowAdvancedModal(true)}
            >
              <div className="advanced-features-title">
                <span className="advanced-features-icon">🧩</span>
                <span className="advanced-features-name">{t('sidebar.advanced') || '高级功能'}</span>
              </div>
            </button>
          </div>
        </>
      )}

      {/* Config button - only when expanded */}
      {!sidebarCollapsed && (
        <div className="sidebar-footer">
          <div className="nav-divider" />
          <button
            className={`nav-item ${activePanel === 'config' ? 'active' : ''}`}
            onClick={() => setActivePanel('config')}
          >
            <span className="nav-icon">⚙️</span>
            <span className="nav-label">{t('sidebar.config')}</span>
          </button>
          <button
            className="nav-item"
            onClick={() => setShowAbout(true)}
          >
            <span className="nav-icon">ℹ️</span>
            <span className="nav-label">{t('sidebar.about')}</span>
            <span className="nav-version">v0.0.3</span>
          </button>
        </div>
      )}

      {showForm && (
        <div className="config-form-overlay" onClick={closeForm}>
          <div className="config-form" onClick={(e) => e.stopPropagation()}>
            <h3>{editingProject ? t('project.edit') || '编辑项目' : t('project.create')}</h3>
            <div className="form-group">
              <label>{t('project.name')}</label>
              <input
                type="text"
                data-testid="project-name-input"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={t('project.name')}
              />
            </div>
            {!editingProject && (
              <div className="form-group">
                <label>{t('project.codeDir')}</label>
                <div className="path-selector">
                  <input
                    type="text"
                    data-testid="project-path-input"
                    value={formPath}
                    readOnly
                    placeholder={t('project.selectDir')}
                  />
                  <button className="select-dir-btn" data-testid="project-select-dir-btn" onClick={handleSelectDirectory}>
                    {t('project.selectDir')}
                  </button>
                </div>
              </div>
            )}
            {editingProject && (
              <div className="form-group">
                <label>{t('project.color') || '颜色'}</label>
                <input
                  type="color"
                  value={formColor || getProjectColor(formName || 'project')}
                  onChange={(e) => setFormColor(e.target.value)}
                  className="color-input"
                />
              </div>
            )}
            <div className="form-actions">
              <button
                className="save-btn"
                data-testid="project-submit-btn"
                onClick={handleSubmitForm}
                disabled={!formName.trim() || (!editingProject && !formPath)}
              >
                {editingProject ? t('common.save') || '保存' : t('common.create')}
              </button>
              <button className="cancel-btn" onClick={closeForm}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Grid Modal */}
      {showRoleModal && (
        <div className="config-form-overlay" onClick={() => { setShowRoleModal(false); setShowCreateRoleForm(false); resetCreateRoleForm(); setRoleManageMode(false); setRoleManageSelected(new Set()); setSystemRoleVisibleRows(4) }}>
          <div className="role-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 className="role-modal-title" style={{ margin: 0 }}>{t('roles.title')}</h3>
            </div>

            {/* Tabs */}
            <div className="skill-tabs">
              <button
                className={`skill-tab ${roleTab === 'system' ? 'active' : ''}`}
                onClick={() => { setRoleTab('system'); setShowCreateRoleForm(false); resetCreateRoleForm(); setRoleManageMode(false); setRoleManageSelected(new Set()) }}
              >
                {t('roles.systemRoles') || '系统角色'} ({builtinRoles.length})
              </button>
              <button
                className={`skill-tab ${roleTab === 'custom' ? 'active' : ''}`}
                onClick={() => { setRoleTab('custom'); setShowCreateRoleForm(false); resetCreateRoleForm(); setRoleManageMode(false); setRoleManageSelected(new Set()) }}
              >
                {t('roles.customRoles') || '自定义角色'} ({customRolesList.length})
              </button>
            </div>

            {/* Create Role Form */}
            {showCreateRoleForm && roleTab === 'custom' ? (
              <div className="skill-create-form">
                <div className="form-group">
                  <label>
                    {t('roles.roleId') || '角色 ID'}
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 400, marginLeft: 6 }}>
                      {t('roles.roleIdHint') || '只能使用英文、数字、下划线和横线，必须以字母开头'}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={newRoleId}
                    onChange={(e) => setNewRoleId(e.target.value)}
                    placeholder="my-custom-role"
                    disabled={!!editingRoleId}
                    style={editingRoleId ? { background: 'var(--bg-secondary)', color: 'var(--text-secondary)' } : undefined}
                  />
                </div>
                <div className="form-group">
                  <label>{t('roles.roleName') || '角色名称'}</label>
                  <input
                    type="text"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder={t('roles.roleNamePlaceholder') || '输入角色名称'}
                  />
                </div>
                <div className="form-group">
                  <label>{t('roles.roleIcon') || '角色图标'}</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    {['🤖', '👨‍💻', '👩‍💻', '⚡', '🔧', '🛡️', '📊', '🎨', '🧠', '🔍', '📝', '🗄️', '🏗️', '🧪', '🐛', '🌐', '💡', '📈'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setNewRoleIcon(emoji)}
                        style={{
                          width: 34,
                          height: 34,
                          fontSize: 18,
                          borderRadius: 6,
                          border: newRoleIcon === emoji ? '2px solid var(--text-primary)' : '1px solid var(--border-color)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          cursor: 'pointer',
                          transform: newRoleIcon === emoji ? 'scale(1.1)' : 'scale(1)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  {newRoleIcon ? (
                    <>
                      <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6, marginTop: 8, display: 'block' }}>
                        {t('roles.iconBg') || '卡片背景色'}
                      </label>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => setNewRoleIconBg('')}
                          title="无卡片背景色"
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            border: newRoleIconBg === '' ? '2px solid var(--text-primary)' : '1px dashed var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-secondary)',
                            fontSize: 11,
                            cursor: 'pointer'
                          }}
                        >
                          {newRoleIconBg === '' ? '✓' : '无'}
                        </button>
                        {['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#64748b'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setNewRoleIconBg(color)}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              border: newRoleIconBg === color ? '2px solid var(--text-primary)' : '1px solid transparent',
                              background: color,
                              cursor: 'pointer'
                            }}
                          >
                            {newRoleIconBg === color && '✓'}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, marginBottom: 0 }}>
                      选择图标后可设置卡片背景色
                    </p>
                  )}
                </div>
                <div className="form-group">
                  <label>{t('roles.systemPrompt') || '系统提示词'}</label>
                  <textarea
                    className="team-task-textarea"
                    value={newRolePrompt}
                    onChange={(e) => setNewRolePrompt(e.target.value)}
                    placeholder={t('roles.systemPromptPlaceholder') || '输入角色的系统提示词...'}
                    style={{ minHeight: 100 }}
                  />
                </div>
                <div className="form-group">
                  <label>
                    {t('roles.profile') || '角色档案'}
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 400, marginLeft: 6 }}>
                      {t('roles.profileHint') || '（给人阅读的角色介绍，留空则默认使用上方系统提示词）'}
                    </span>
                  </label>
                  <textarea
                    className="team-task-textarea"
                    value={newRoleProfile}
                    onChange={(e) => setNewRoleProfile(e.target.value)}
                    placeholder={t('roles.profilePlaceholder') || '输入角色档案描述，用于在角色详情页展示...'}
                    style={{ minHeight: 80 }}
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <label style={{ marginBottom: 0, fontSize: 14, lineHeight: 1 }}>{t('roles.boundSkills') || '技能'}</label>
                    <button
                      className="save-btn"
                      style={{ width: 'auto', padding: '2px 8px', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center' }}
                      onClick={() => setSkillSelectionOpen(true)}
                    >
                      {t('common.add') || '添加'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 8, background: 'var(--bg-secondary)', borderRadius: 6, minHeight: 38, border: '1px solid var(--border-color)' }}>
                    {newRoleSkills.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('roles.noSkills') || '暂无可用技能'}</span>
                    ) : (
                      newRoleSkills.map((id) => {
                        const skill = skills.find((s) => s.id === id)
                        return skill ? (
                          <div
                            key={id}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: 'var(--bg-primary)', borderRadius: 4 }}
                          >
                            <span style={{ fontSize: 13 }}>{skill.name}</span>
                            <button
                              type="button"
                              onClick={() => setNewRoleSkills((prev) => prev.filter((x) => x !== id))}
                              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
                              title={t('common.delete') || '移除'}
                            >
                              ×
                            </button>
                          </div>
                        ) : null
                      })
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <label style={{ marginBottom: 0, fontSize: 14, lineHeight: 1 }}>{t('roles.boundWikis') || '知识库'}</label>
                    <button
                      className="save-btn"
                      style={{ width: 'auto', padding: '2px 8px', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center' }}
                      onClick={() => setWikiSelectionOpen(true)}
                    >
                      {t('common.add') || '添加'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 8, background: 'var(--bg-secondary)', borderRadius: 6, minHeight: 38, border: '1px solid var(--border-color)' }}>
                    {newRoleWikiIds.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('roles.noWikis') || '暂无可用知识库'}</span>
                    ) : (
                      newRoleWikiIds.map((id) => {
                        const wiki = wikiKnowledgeBases.find((w) => w.id === id)
                        return wiki ? (
                          <div
                            key={id}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: 'var(--bg-primary)', borderRadius: 4 }}
                          >
                            <span style={{ fontSize: 13 }}>{wiki.name}</span>
                            <button
                              type="button"
                              onClick={() => setNewRoleWikiIds((prev) => prev.filter((x) => x !== id))}
                              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
                              title={t('common.delete') || '移除'}
                            >
                              ×
                            </button>
                          </div>
                        ) : null
                      })
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <label style={{ marginBottom: 0, fontSize: 14, lineHeight: 1 }}>{t('roles.boundWorkflows') || '工作流'}</label>
                    <button
                      className="save-btn"
                      style={{ width: 'auto', padding: '2px 8px', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center' }}
                      onClick={() => setWorkflowSelectionOpen(true)}
                    >
                      {t('common.add') || '添加'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 8, background: 'var(--bg-secondary)', borderRadius: 6, minHeight: 38, border: '1px solid var(--border-color)' }}>
                    {newRoleWorkflowIds.length === 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('roles.noWorkflows') || '暂无可用工作流'}</span>
                    ) : (
                      newRoleWorkflowIds.map((id) => {
                        const workflow = workflows.find((w) => w.id === id)
                        return workflow ? (
                          <div
                            key={id}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: 'var(--bg-primary)', borderRadius: 4 }}
                          >
                            <span style={{ fontSize: 13 }}>{workflow.name}</span>
                            <button
                              type="button"
                              onClick={() => setNewRoleWorkflowIds((prev) => prev.filter((x) => x !== id))}
                              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
                              title={t('common.delete') || '移除'}
                            >
                              ×
                            </button>
                          </div>
                        ) : null
                      })
                    )}
                  </div>
                </div>

                <div className="form-actions">
                  <button className="save-btn" onClick={handleSaveRole}>
                    {editingRoleId ? (t('common.save') || '保存') : (t('common.create'))}
                  </button>
                  <button className="cancel-btn" onClick={() => { setShowCreateRoleForm(false); resetCreateRoleForm() }}>
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Custom tab actions */}
                {roleTab === 'custom' && !roleManageMode && (
                  <div style={{ marginBottom: 10, display: 'flex', gap: 8 }}>
                    <button
                      className="cancel-btn"
                      style={{ flex: 1, justifyContent: 'center', fontSize: 12 }}
                      onClick={handleImportRole}
                    >
                      📥 {t('roles.import') || '导入'}
                    </button>
                    <button
                      className="cancel-btn"
                      style={{ flex: 1, justifyContent: 'center', fontSize: 12 }}
                      onClick={() => { resetCreateRoleForm(); setShowCreateRoleForm(true) }}
                    >
                      + {t('roles.newRole') || '新建角色'}
                    </button>
                  </div>
                )}

                <div className="role-grid-scroll">
                  <div className="role-grid">
                    {(roleTab === 'system' ? visibleBuiltinRoles : customRolesList).map((role) => {
                      const roleName = role.nameKey ? t(role.nameKey) || role.name : role.name
                      const isActiveCard = currentRoleId === role.id
                      const isSelectedCard = roleManageMode && roleManageSelected.has(role.id)
                      const isHovered = hoveredRoleId === role.id
                      return (
                        <button
                          key={role.id}
                          className={`role-card ${isActiveCard ? 'active' : ''} ${isSelectedCard ? 'selected' : ''}`}
                          style={{
                            background: isActiveCard
                              ? 'var(--accent)'
                              : isHovered && role.iconBg
                                ? hexToRgba(role.iconBg, 0.25)
                                : role.iconBg
                                  ? hexToRgba(role.iconBg, 0.15)
                                  : undefined,
                            color: isActiveCard ? '#fff' : undefined,
                            borderColor: isActiveCard
                              ? 'var(--accent)'
                              : isHovered
                                ? 'var(--accent-blue)'
                                : role.iconBg
                                  ? hexToRgba(role.iconBg, 0.4)
                                  : undefined
                          }}
                          onMouseEnter={() => setHoveredRoleId(role.id)}
                          onMouseLeave={() => setHoveredRoleId(null)}
                          onClick={async () => {
                            if (roleManageMode && !role.isBuiltin) {
                              setRoleManageSelected((prev) => {
                                const next = new Set(prev)
                                if (next.has(role.id)) next.delete(role.id)
                                else next.add(role.id)
                                return next
                              })
                              return
                            }
                            setDetailRole(role)
                            try {
                              const profile = await window.electronAPI.role.getProfileForAny(role.id)
                              setProfileHtml(profile ? renderMarkdown(profile) : '')
                            } catch {
                              setProfileHtml('')
                            }
                            setShowRoleDetail(true)
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                            <span
                              className="role-card-icon"
                              style={{
                                fontSize: 22,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              {role.icon}
                            </span>
                          </div>
                          <span className="role-card-name">{roleName}</span>
                        </button>
                      )
                    })}
                    {(roleTab === 'system' ? visibleBuiltinRoles : customRolesList).length === 0 && (
                      <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-secondary)', padding: 20, fontSize: 13 }}>
                        {t('roles.noCustomRoles') || '暂无自定义角色，点击上方按钮新建'}
                      </div>
                    )}
                  </div>
                </div>

                {roleTab === 'system' && visibleBuiltinRoles.length < builtinRoles.length && (
                  <button
                    className="show-more-roles-btn"
                    onClick={() => setSystemRoleVisibleRows((prev) => prev + 2)}
                  >
                    {t('roles.showMoreRoles') || '显示更多专家角色'} ...
                  </button>
                )}
              </>
            )}

            {!showCreateRoleForm && (
              <div className="form-actions">
                {roleTab === 'custom' && roleManageMode && (
                  <>
                    <button
                      className="cancel-btn danger"
                      style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                      onClick={handleDeleteSelectedRoles}
                      disabled={roleManageSelected.size === 0}
                    >
                      {t('common.delete') || '删除'} ({roleManageSelected.size})
                    </button>
                    <button
                      className="cancel-btn"
                      style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                      onClick={() => { setRoleManageMode(false); setRoleManageSelected(new Set()) }}
                    >
                      {t('common.cancel') || '取消'}
                    </button>
                  </>
                )}
                {roleTab === 'custom' && !roleManageMode && customRolesList.length > 0 && (
                  <>
                    <button
                      className="cancel-btn"
                      style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                      onClick={() => window.electronAPI.role.openDir && window.electronAPI.role.openDir()}
                    >
                      {t('roles.openDir') || '打开目录'}
                    </button>
                    <button
                      className="cancel-btn"
                      style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                      onClick={() => setRoleManageMode(true)}
                    >
                      {t('roles.manage') || '管理'}
                    </button>
                  </>
                )}
                <button
                  className="cancel-btn"
                  style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                  onClick={() => { setShowRoleModal(false); setShowCreateRoleForm(false); resetCreateRoleForm(); setRoleManageMode(false); setRoleManageSelected(new Set()); setSystemRoleVisibleRows(4) }}
                >
                  {t('common.close') || '关闭'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Advanced Features Modal */}
      {showAdvancedModal && (
        <div className="config-form-overlay" onClick={() => setShowAdvancedModal(false)}>
          <div className="role-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h3 className="role-modal-title" style={{ margin: 0 }}>{t('sidebar.advanced') || '高级功能'}</h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="advanced-feature-item"
                onClick={() => {
                  setShowAdvancedModal(false)
                  setSkillModalRoleId(undefined)
                  setShowSkillModal(true)
                }}
              >
                <span className="advanced-feature-icon">⚡</span>
                <div className="advanced-feature-info">
                  <span className="advanced-feature-name">{t('skills.title')}</span>
                  <span className="advanced-feature-desc">{t('skills.description') || '管理技能库，为角色添加技能'}</span>
                </div>
              </button>

              <button
                className="advanced-feature-item"
                onClick={() => {
                  setShowAdvancedModal(false)
                  setShowTeamCreateModal(true)
                }}
              >
                <span className="advanced-feature-icon">👥</span>
                <div className="advanced-feature-info">
                  <span className="advanced-feature-name">{t('team.create')}</span>
                  <span className="advanced-feature-desc">{t('team.featureDesc') || '创建 Agent 团队，多角色协作'}</span>
                </div>
              </button>

              <button
                className="advanced-feature-item"
                onClick={() => {
                  setShowAdvancedModal(false)
                  setWorkflowPanelReadOnly(false)
                  setWorkflowPanelFilterIds([])
                  setShowWorkflowPanel(true)
                }}
              >
                <span className="advanced-feature-icon">🔄</span>
                <div className="advanced-feature-info">
                  <span className="advanced-feature-name">{t('workflow.title') || '工作流'}</span>
                  <span className="advanced-feature-desc">{t('workflow.description') || '管理和执行自动化工作流'}</span>
                </div>
              </button>

              <button
                className="advanced-feature-item"
                onClick={() => {
                  setShowAdvancedModal(false)
                  setWikiPanelReadOnly(false)
                  setWikiPanelFilterIds([])
                  setShowLlmWikiPanel(true)
                }}
              >
                <span className="advanced-feature-icon">📚</span>
                <div className="advanced-feature-info">
                  <span className="advanced-feature-name">{t('wiki.title') || 'LLM Wiki 知识库'}</span>
                  <span className="advanced-feature-desc">{t('wiki.description') || '管理知识库，为AI提供只读参考'}</span>
                </div>
              </button>
            </div>

            <div className="form-actions" style={{ marginTop: 16 }}>
              <button className="cancel-btn" onClick={() => setShowAdvancedModal(false)}>
                {t('common.close') || '关闭'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Detail Modal */}
      {showRoleDetail && detailRole && (
        <div className="config-form-overlay" onClick={() => setShowRoleDetail(false)}>
          <div className="role-detail-modal" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const roleName = detailRole.nameKey ? t(detailRole.nameKey) || detailRole.name : detailRole.name
              const boundSkills = skills.filter((s) => detailRole.skills?.includes(s.id))
              const boundWikis = wikiKnowledgeBases.filter((w) => detailRole.wikiIds?.includes(w.id))
              const boundWorkflows = workflows.filter((w) => detailRole.workflowIds?.includes(w.id))

              const handleActivateRole = async () => {
                if (!activeProjectId || !isAITool) return
                const project = projects.find((p) => p.id === activeProjectId)
                if (!project) return

                await window.electronAPI.role.copyToProject(project.codeDir, detailRole.id)
                setActiveRole(activeProjectId, detailRole.id)

                const boundSkillIds = detailRole.skills || []
                if (boundSkillIds.length > 0 && activeToolType && activeToolType as string !== 'shell') {
                  await window.electronAPI.skill.deploy(project.codeDir, boundSkillIds, activeToolType)
                }

                const boundWikiIds = detailRole.wikiIds || []
                for (const wikiId of boundWikiIds) {
                  await window.electronAPI.llmWiki.linkToProject(wikiId, project.id, project.codeDir)
                }

                const boundWorkflowIds = detailRole.workflowIds || []
                for (const workflowId of boundWorkflowIds) {
                  await window.electronAPI.workflow.copyToProject(project.codeDir, workflowId)
                }

                setShowRoleDetail(false)
                setShowRoleModal(false)
                setProfileHtml('')
                setSystemRoleVisibleRows(4)

                const skillNote = boundSkillIds.length > 0
                  ? `\n技能已部署到项目目录，包含: ${boundSkillIds.join(', ')}`
                  : ''
                const wikiNote = boundWikiIds.length > 0
                  ? `\n知识库已关联到项目，包含: ${boundWikiIds.join(', ')}`
                  : ''
                const workflowNote = boundWorkflowIds.length > 0
                  ? `\n工作流已复制到项目目录，包含: ${boundWorkflowIds.join(', ')}`
                  : ''
                const command = `创建Agent专家角色，已经放在项目的.baxcode\\roles\\${roleName}中，请先阅读 INDEX.md 文件了解角色配置、提示词路径、依赖的技能/知识库/工作流，然后根据需要读取 system.md 和其他相关文件。${skillNote}${wikiNote}${workflowNote}`
                if (activeTerminalId && isAITool) {
                  setPendingInput({ terminalId: activeTerminalId, text: command })
                  updateTerminalRoleName(activeTerminalId, roleName)
                }
              }

              return (
                <>
                  <div className="role-detail-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span
                        className="role-detail-icon"
                        style={{
                          fontSize: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {detailRole.icon}
                      </span>
                      <span className="role-detail-name">{roleName}</span>
                    </div>
                    <button
                      className={`save-btn ${!activeProjectId || !isAITool ? 'tooltip-trigger' : ''}`}
                      disabled={!activeProjectId || !isAITool}
                      data-tooltip={!activeProjectId ? t('project.messages.noProject') : !isAITool ? t('project.messages.noTerminal') : undefined}
                      onClick={handleActivateRole}
                    >
                      {t('roles.activate') || '激活此角色'}
                    </button>
                  </div>
                  <div
                    className="role-detail-body"
                    dangerouslySetInnerHTML={{ __html: profileHtml }}
                  />
                  {(boundSkills.length > 0 || boundWikis.length > 0 || boundWorkflows.length > 0) && (
                    <>
                      {boundSkills.length > 0 && (
                        <div
                          className={`role-detail-section ${!detailRole.isBuiltin ? 'clickable' : ''}`}
                          onClick={!detailRole.isBuiltin ? () => {
                            setSkillModalRoleId(detailRole.id)
                            setShowSkillModal(true)
                          } : undefined}
                        >
                          <span className="role-skills-label">{t('roles.boundSkills') || '技能'}:</span>
                          <div className="role-skills-chips">
                            {boundSkills.map((s) => (
                              <span key={s.id} className="skill-chip">{s.name}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {boundWikis.length > 0 && (
                        <div
                          className={`role-detail-section ${!detailRole.isBuiltin ? 'clickable' : ''}`}
                          onClick={!detailRole.isBuiltin ? () => {
                            setWikiPanelReadOnly(true)
                            setWikiPanelFilterIds(boundWikis.map((w) => w.id))
                            setShowLlmWikiPanel(true)
                          } : undefined}
                        >
                          <span className="role-skills-label">{t('roles.boundWikis') || '知识库'}:</span>
                          <div className="role-skills-chips">
                            {boundWikis.map((w) => (
                              <span key={w.id} className="skill-chip">{w.name}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {boundWorkflows.length > 0 && (
                        <div
                          className={`role-detail-section ${!detailRole.isBuiltin ? 'clickable' : ''}`}
                          onClick={!detailRole.isBuiltin ? () => {
                            setWorkflowPanelReadOnly(true)
                            setWorkflowPanelFilterIds(boundWorkflows.map((w) => w.id))
                            setShowWorkflowPanel(true)
                          } : undefined}
                        >
                          <span className="role-skills-label">{t('roles.boundWorkflows') || '工作流'}:</span>
                          <div className="role-skills-chips">
                            {boundWorkflows.map((w) => (
                              <span key={w.id} className="skill-chip">{w.name}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <div className="form-actions">
                    {detailRole.isBuiltin && (
                      <button
                        className="cancel-btn"
                        style={{ minWidth: 'auto', padding: '8px 12px' }}
                        onClick={() => {
                          setSkillModalRoleId(detailRole.id)
                          setShowSkillModal(true)
                        }}
                      >
                        {t('skills.title')}
                      </button>
                    )}
                    {!detailRole.isBuiltin && (
                      <>
                        <button
                          className="cancel-btn"
                          style={{ minWidth: 'auto', padding: '8px 12px' }}
                          onClick={() => handleExportRole(detailRole.id)}
                        >
                          {t('roles.export') || '导出'}
                        </button>
                        <button
                          className="cancel-btn"
                          style={{ minWidth: 'auto', padding: '8px 12px' }}
                          onClick={() => handleStartEditRole(detailRole)}
                        >
                          {t('roles.edit') || '编辑'}
                        </button>
                      </>
                    )}
                    <button
                      className="cancel-btn"
                      style={{ minWidth: 'auto', padding: '8px 12px' }}
                      onClick={() => setShowRoleDetail(false)}
                    >
                      {t('common.close') || '关闭'}
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* About Modal */}

      {/* Skill Modal */}
      <SkillModal
        show={showSkillModal}
        onClose={() => setShowSkillModal(false)}
        roleId={skillModalRoleId}
        onDeploy={() => {
          if (skillModalRoleId) {
            setShowRoleDetail(true)
          }
        }}
      />

      {/* Team Create Modal */}
      <TeamCreateModal
        show={showTeamCreateModal}
        onClose={() => setShowTeamCreateModal(false)}
      />

      {showAbout && (
        <div className="config-form-overlay" onClick={() => setShowAbout(false)}>
          <div className="about-modal" onClick={(e) => e.stopPropagation()}>
            <div className="about-header">
              <span className="about-logo">{t('app.title')}</span>
              <span className="about-badge">v0.0.3</span>
              <button className="about-changelog-btn" onClick={() => setShowChangelog(!showChangelog)}>{showChangelog ? (t('common.back') || '返回') : (t('about.changelog') || '更新内容')}</button>
            </div>
            <div className="about-body">
              {showChangelog ? (
                <section className="about-section">
                  <h4>v0.0.3 (2026-06-30)</h4>
                  <div className="about-changelog">
                    <div className="changelog-group">
                      <h5 className="changelog-heading">{t('changelog.new') || '新增'}</h5>
                      <ul>
                        <li>用户配置持久化（主题、语言、日志开关、置顶工具重启后自动恢复）</li>
                        <li>AI 工具导航栏自定义（默认显示 5 个，最少 1 个，最多 6 个）</li>
                        <li>内部登录工具分区显示（Kimi、CodeBuddy、Cline）</li>
                        <li>所有 AI 工具按项目统计 Token 输入/输出量</li>
                      </ul>
                    </div>
                    <div className="changelog-group">
                      <h5 className="changelog-heading">{t('changelog.improved') || '优化'}</h5>
                      <ul>
                        <li>Claude Code / Cline 的 Anthropic 请求直接转发，不再转换格式</li>
                        <li>AOE Code 支持 AOE_HOME 环境变量，配置统一到 ~/.baxcode/tools/</li>
                        <li>Codex 使用 CODEX_HOME 匹配原生二进制行为</li>
                        <li>所有 AI 工具禁止自动更新弹窗</li>
                      </ul>
                    </div>
                    <div className="changelog-group">
                      <h5 className="changelog-heading">{t('changelog.fixed') || '修复'}</h5>
                      <ul>
                        <li>终端 _isDisposed 错误和监听器内存泄漏</li>
                        <li>Gemini / Codex 代理流式资源泄漏</li>
                        <li>OpenCode Responses API 流式 tool call 丢失</li>
                        <li>Sidebar button-in-button DOM 嵌套警告</li>
                      </ul>
                    </div>
                  </div>
                </section>
              ) : (
                <>
                  <section className="about-slogan">
                    <p>{t('about.slogan')}</p>
                    <p className="about-mission">{t('about.mission')}</p>
                  </section>

                  <section className="about-section">
                    <h4>{t('settings.theme') || '主题'}</h4>
                    <ThemeSwitch />
                  </section>

                  <section className="about-section">
                    <h4>{t('settings.language') || '语言'}</h4>
                    <LanguageSwitch />
                  </section>

                  <section className="about-section">
                    <h4>{t('settings.moreSettings') || '更多设置'}</h4>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <label className="devmode-toggle" style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14 }}>
                        <input
                          type="checkbox"
                          checked={devMode}
                          onChange={(e) => setDevMode(e.target.checked)}
                          style={{ cursor: 'pointer' }}
                        />
                        <span>{t('settings.writeLogsHint') || '开启后将所有日志写到 Logs 文件中'}</span>
                      </label>
                      <button
                        className="hermes-home-btn"
                        onClick={() => window.electronAPI.app.openLogs().catch(() => {})}
                        title={t('settings.viewLogs') || '打开日志目录'}
                      >
                        {t('settings.viewLogs') || '查看日志'}
                      </button>
                    </div>
                  </section>

                  <section className="about-section">
                    <h4>{t('about.features')}</h4>
                    <ul>
                      <li><strong>{t('about.feature1Title')}</strong> — {t('about.feature1Desc')}</li>
                      <li><strong>{t('about.feature2Title')}</strong> — {t('about.feature2Desc')}</li>
                      <li><strong>{t('about.feature3Title')}</strong> — {t('about.feature3Desc')}</li>
                      <li><strong>{t('about.feature4Title')}</strong> — {t('about.feature4Desc')}</li>
                      <li><strong>{t('about.feature5Title')}</strong> — {t('about.feature5Desc')}</li>
                      <li><strong>{t('about.feature6Title')}</strong> — {t('about.feature6Desc')}</li>
                    </ul>
                  </section>

                  <section className="about-section">
                    <h4>{t('about.developer')}</h4>
                    <p className="about-company">{t('about.company')}</p>
                    <p className="about-tagline">{t('about.tagline')}</p>
                    <p className="about-desc">{t('about.description')}</p>
                    <p className="about-philosophy">{t('about.philosophy')}</p>
                  </section>
                </>
              )}
            </div>
            <div className="form-actions">
              <button className="cancel-btn" onClick={() => setShowAbout(false)}>
                {t('common.close') || '关闭'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workflow Panel */}
      <WorkflowPanel
        show={showWorkflowPanel}
        readOnly={workflowPanelReadOnly}
        filterIds={workflowPanelFilterIds}
        onClose={() => {
          setShowWorkflowPanel(false)
          setWorkflowPanelReadOnly(false)
          setWorkflowPanelFilterIds([])
        }}
      />

      {/* LLM Wiki Panel */}
      <LlmWikiPanel
        show={showLlmWikiPanel}
        readOnly={wikiPanelReadOnly}
        filterIds={wikiPanelFilterIds}
        onClose={() => {
          setShowLlmWikiPanel(false)
          setWikiPanelReadOnly(false)
          setWikiPanelFilterIds([])
        }}
      />

      {/* Selection modals for role creation */}
      <SkillModal
        show={skillSelectionOpen}
        onClose={() => setSkillSelectionOpen(false)}
        selectionMode
        initialSelectedIds={newRoleSkills}
        onSelect={(ids) => setNewRoleSkills(ids)}
      />
      <LlmWikiPanel
        show={wikiSelectionOpen}
        onClose={() => setWikiSelectionOpen(false)}
        selectionMode
        initialSelectedIds={newRoleWikiIds}
        onSelect={(ids) => setNewRoleWikiIds(ids)}
      />
      <WorkflowPanel
        show={workflowSelectionOpen}
        onClose={() => setWorkflowSelectionOpen(false)}
        selectionMode
        initialSelectedIds={newRoleWorkflowIds}
        onSelect={(ids) => setNewRoleWorkflowIds(ids)}
      />
    </aside>
  )
}

export default Sidebar
