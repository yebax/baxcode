import { useEffect, useState, useRef, useCallback } from 'react'
import { useAppStore } from '../store'
import { useI18n } from '../locales'
import { showInputDialog } from './InputDialog'

function getProjectColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const hue = Math.abs(hash % 360)
  return `hsl(${hue}, 65%, 45%)`
}

const formatSize = (bytes: number): string => {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let size = bytes
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024
    i++
  }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

const formatNumber = (n: number): string => {
  return n.toLocaleString()
}

const formatDateTime = (timestamp: number): string => {
  if (!timestamp) return '-'
  const d = new Date(timestamp)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const TOOL_LABELS: Record<string, string> = {
  'claude-code': 'Claude Code',
  'codex': 'Codex',
  'kimi-cli': 'Kimi CLI',
  'gemini-cli': 'Gemini CLI',
  'qwen-code': 'Qwen Code',
  'codebuddy': 'CodeBuddy',
  'hermes': 'Hermes Agent',
  'shell': 'Shell'
}

const ProjectInfoPanel = ({ projectId }: { projectId: string }) => {
  const {
    projects, roles, skills, teams, workflows,
    wikiKnowledgeBases, wikiProjectLinks,
    activeRoleIds, roleSkills,
    projectStats, setProjectStats, updateProjectStats, updateProject
  } = useAppStore()
  const { t } = useI18n()
  const [lastModified, setLastModified] = useState<number>(0)
  const [projectSize, setProjectSize] = useState<number>(0)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)

  const project = projects.find((p) => p.id === projectId)
  const stats = projectStats[projectId]

  // Fetch project stats and last modified time
  useEffect(() => {
    if (!projectId) return

    const fetchData = async () => {
      try {
        const s = await window.electronAPI.stats.getByProject(projectId)
        updateProjectStats(projectId, s)
      } catch {}
    }
    fetchData()

    // Fetch all stats on first load
    if (Object.keys(projectStats).length === 0) {
      window.electronAPI.stats.getAll().then(setProjectStats).catch(() => {})
    }
  }, [projectId])

  useEffect(() => {
    if (!project) return
    window.electronAPI.project.getLastModified(project.codeDir).then(setLastModified).catch(() => {})
    window.electronAPI.project.getSize(project.codeDir).then(setProjectSize).catch(() => {})
  }, [project?.codeDir])

  // Auto-refresh stats every 5s when session is active
  useEffect(() => {
    if (!stats?.sessionStartTime) return
    const timer = setInterval(async () => {
      try {
        const s = await window.electronAPI.stats.getByProject(projectId)
        updateProjectStats(projectId, s)
      } catch {}
    }, 5000)
    return () => clearInterval(timer)
  }, [stats?.sessionStartTime, projectId])

  // Close more menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleRenameProject = useCallback(() => {
    setShowMoreMenu(false)
    if (project) {
      showInputDialog({
        title: t('projectInfo.renameProject'),
        message: t('projectInfo.enterNewName'),
        defaultValue: project.name,
        placeholder: t('projectInfo.projectNamePlaceholder'),
        onConfirm: async (newName) => {
          try {
            await updateProject(projectId, { name: newName })
          } catch (error) {
            console.error('Failed to rename project:', error)
          }
        }
      })
    }
  }, [project, projectId, updateProject, t])

  if (!project) return null

  const activeRoleId = activeRoleIds[projectId]
  const activeRole = activeRoleId ? roles.find((r) => r.id === activeRoleId) : null

  // Teams for this project
  const projectTeams = teams.filter((t) => t.projectId === projectId)

  // Skills for active role
  const activeRoleSkillIds = activeRoleId ? (roleSkills[activeRoleId] || []) : []
  const activeRoleSkills = skills.filter((s) => activeRoleSkillIds.includes(s.id))

  // Linked wikis
  const links = wikiProjectLinks[projectId] || []
  const linkedWikis = links.map((l) => {
    const wiki = wikiKnowledgeBases.find((w) => w.id === l.wikiId)
    return wiki || { id: l.wikiId, name: l.wikiName, docCount: 0 }
  })

  // Token totals
  const totalPromptTokens = stats?.toolStats.reduce((sum: number, t: any) => sum + t.promptTokens, 0) || 0
  const totalCompletionTokens = stats?.toolStats.reduce((sum: number, t: any) => sum + t.completionTokens, 0) || 0
  const totalTokens = totalPromptTokens + totalCompletionTokens
  const totalRequests = stats?.toolStats.reduce((sum: number, t: any) => sum + t.requestCount, 0) || 0

  const statusLabel = project.status === 'active' ? t('project.statusActive')
    : project.status === 'paused' ? t('project.statusPaused')
    : project.status === 'completed' ? t('project.statusCompleted')
    : project.status === 'archived' ? t('project.statusArchived')
    : t('project.statusActive')

  return (
    <div className="project-info-panel">
      {/* Header */}
      <div className="project-info-header">
        <div
          className="project-info-avatar"
          style={{ backgroundColor: project.color || getProjectColor(project.name) }}
        >
          {project.name.charAt(0).toUpperCase()}
        </div>
        <div className="project-info-header-content">
          <div className="project-info-name-row">
            <div className="project-info-name">{project.name}</div>
            <div className="project-info-more-wrapper" ref={moreMenuRef}>
              <button
                className="project-info-more-btn"
                onClick={() => setShowMoreMenu(!showMoreMenu)}
                title={t('common.more')}
              >
                ⋯
              </button>
              {showMoreMenu && (
                <div className="project-info-more-menu">
                  <button
                    className="project-info-more-menu-item"
                    onClick={handleRenameProject}
                  >
                    <span className="menu-icon">✏️</span>
                    {t('projectInfo.renameProject')}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="project-info-path">{project.codeDir}</div>
        </div>
      </div>

      {/* Info Grid */}
      <div className="project-info-grid">
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.projectPath')}</span>
          <span className="info-field-value">{project.codeDir}</span>
        </div>
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.createdAt')}</span>
          <span className="info-field-value">{formatDateTime(project.createdAt)}</span>
        </div>
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.lastModified')}</span>
          <span className="info-field-value">{formatDateTime(lastModified)}</span>
        </div>
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.projectSize')}</span>
          <span className="info-field-value">{projectSize > 0 ? formatSize(projectSize) : '-'}</span>
        </div>
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.status')}</span>
          <span className="info-field-value">{statusLabel}</span>
        </div>
        <div className="info-field">
          <span className="info-field-label">{t('projectInfo.tokenUsage')}</span>
          <span className="info-field-value">{totalTokens > 0 ? formatNumber(totalTokens) : '-'}</span>
        </div>
      </div>

      {/* AI Tools Used */}
      {stats && stats.toolStats.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.aiTools')}</div>
          <div className="tag-list">
            {stats.toolStats.map((ts) => (
              <span key={ts.toolType} className="tag-chip">
                {TOOL_LABELS[ts.toolType] || ts.toolType}
                <span className="tag-chip-count">{ts.requestCount}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Active Role */}
      {activeRole && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.activeRoles')}</div>
          <div className="tag-list">
            <span className="tag-chip">
              <span>{activeRole.icon}</span>
              {activeRole.nameKey ? t(activeRole.nameKey) || activeRole.name : activeRole.name}
            </span>
          </div>
        </div>
      )}

      {/* Teams */}
      {projectTeams.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.teams')}</div>
          <div className="tag-list">
            {projectTeams.map((team) => (
              <span key={team.id} className="tag-chip">
                👥 {team.name}
                <span className="tag-chip-count">{team.members.length}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Skills */}
      {activeRoleSkills.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.skills')}</div>
          <div className="tag-list">
            {activeRoleSkills.map((s) => (
              <span key={s.id} className="tag-chip">⚡ {s.name}</span>
            ))}
          </div>
        </div>
      )}

      {/* Workflows */}
      {workflows.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.workflows')}</div>
          <div className="tag-list">
            {workflows.map((w) => (
              <span key={w.id} className="tag-chip">🔄 {w.name}</span>
            ))}
          </div>
        </div>
      )}

      {/* Knowledge Bases */}
      {linkedWikis.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.knowledgeBases')}</div>
          <div className="tag-list">
            {linkedWikis.map((w) => (
              <span key={w.id} className="tag-chip">
                📚 {w.name}
                {'docCount' in w && w.docCount > 0 && <span className="tag-chip-count">{w.docCount}</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Token Usage Table */}
      {stats && stats.toolStats.length > 0 && (
        <div className="project-info-section">
          <div className="section-title">{t('projectInfo.tokenUsage')}</div>
          <table className="token-table">
            <thead>
              <tr>
                <th>{t('projectInfo.toolType')}</th>
                <th>{t('projectInfo.promptTokens')}</th>
                <th>{t('projectInfo.completionTokens')}</th>
                <th>{t('projectInfo.totalTokens')}</th>
                <th>{t('projectInfo.requestCount')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.toolStats.map((ts) => (
                <tr key={ts.toolType}>
                  <td>{TOOL_LABELS[ts.toolType] || ts.toolType}</td>
                  <td>{formatNumber(ts.promptTokens)}</td>
                  <td>{formatNumber(ts.completionTokens)}</td>
                  <td>{formatNumber(ts.totalTokens)}</td>
                  <td>{ts.requestCount}</td>
                </tr>
              ))}
              <tr className="token-table-total">
                <td><strong>{t('projectInfo.total')}</strong></td>
                <td><strong>{formatNumber(totalPromptTokens)}</strong></td>
                <td><strong>{formatNumber(totalCompletionTokens)}</strong></td>
                <td><strong>{formatNumber(totalTokens)}</strong></td>
                <td><strong>{totalRequests}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Empty state */}
      {(!stats || stats.toolStats.length === 0) && (
        <div className="project-info-empty">
          {t('projectInfo.noStats')}
        </div>
      )}
    </div>
  )
}

export default ProjectInfoPanel
