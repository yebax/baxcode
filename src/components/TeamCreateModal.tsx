import { useState, useEffect } from 'react'
import { useAppStore } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'
import { v4 as uuidv4 } from 'uuid'

interface TeamCreateModalProps {
  show: boolean
  onClose: () => void
}

const TOOL_OPTIONS = [
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'codex', name: 'Codex CLI' },
  { id: 'kimi-cli', name: 'Kimi Code' },
  { id: 'gemini-cli', name: 'Gemini CLI' },
  { id: 'qwen-code', name: 'Qwen Code' },
  { id: 'codebuddy', name: 'CodeBuddy' },
  { id: 'opencode', name: 'OpenCode' },
  { id: 'aoe-code', name: 'AOE Code' },
  { id: 'cline', name: 'Cline' },
  { id: 'mimo-code', name: 'Mimo Code' }
]

const TeamCreateModal = ({ show, onClose }: TeamCreateModalProps) => {
  const { roles, activeProjectId, addTeam, enabledTools } = useAppStore()
  const { t } = useI18n()

  const [step, setStep] = useState(1)
  const [mode, setMode] = useState<'multi-terminal' | 'claude-agents'>('claude-agents')
  const [toolType, setToolType] = useState('claude-code')
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set())
  const [roleTab, setRoleTab] = useState<'system' | 'custom'>('system')
  const [teamName, setTeamName] = useState('')
  const [taskDesc, setTaskDesc] = useState('')

  const agentToolOptions = TOOL_OPTIONS.filter((t) => ['claude-code', 'aoe-code'].includes(t.id) && enabledTools.includes(t.id))
  const multiToolOptions = TOOL_OPTIONS.filter((t) => enabledTools.includes(t.id))

  // Reset toolType when mode changes and current selection is not available
  useEffect(() => {
    if (mode === 'claude-agents') {
      if (agentToolOptions.length > 0 && !agentToolOptions.find((t) => t.id === toolType)) {
        setToolType(agentToolOptions[0].id)
      }
    } else {
      if (multiToolOptions.length > 0 && !multiToolOptions.find((t) => t.id === toolType)) {
        setToolType(multiToolOptions[0].id)
      }
    }
  }, [mode])

  const resetForm = () => {
    setStep(1)
    setMode('claude-agents')
    setToolType('claude-code')
    setSelectedRoleIds(new Set())
    setTeamName('')
    setTaskDesc('')
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const toggleRole = (roleId: string) => {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev)
      if (next.has(roleId)) {
        next.delete(roleId)
      } else {
        next.add(roleId)
      }
      return next
    })
  }

  const canNext = () => {
    if (step === 1) return true
    if (step === 2) return selectedRoleIds.size >= 2
    if (step === 3) return taskDesc.trim().length > 0
    return true
  }

  const handleLaunch = async () => {
    if (!activeProjectId) {
      showAlert(t('team.noProject'))
      return
    }

    const members = Array.from(selectedRoleIds).map((roleId) => {
      const role = roles.find((r) => r.id === roleId)
      return {
        roleId,
        roleName: role?.name || roleId,
        icon: role?.icon || '🤖',
        skills: [],
        status: 'pending' as const
      }
    })

    const config = {
      id: uuidv4(),
      projectId: activeProjectId,
      name: teamName.trim() || `${t('team.title')} ${new Date().toLocaleTimeString()}`,
      description: taskDesc.trim(),
      mode,
      toolType,
      members
    }

    try {
      const team = await window.electronAPI.team.create(config)
      addTeam(team)
      showAlert(t('team.launchSuccess'))
      handleClose()
    } catch (error) {
      console.error('Failed to create team:', error)
      showAlert(t('team.launchFailed'))
    }
  }

  if (!show) return null

  const availableTools = mode === 'claude-agents' ? agentToolOptions : multiToolOptions

  return (
    <div className="config-form-overlay" onClick={handleClose}>
      <div className="team-create-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="team-create-title">{t('team.createTitle')}</h3>

        {/* Step indicator */}
        <div className="team-step-indicator">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`team-step-dot ${s === step ? 'active' : s < step ? 'done' : ''}`}
            />
          ))}
        </div>

        {/* Step 1: Mode selection */}
        {step === 1 && (
          <>
            <div className="team-mode-options">
              <button
                className={`team-mode-option ${mode === 'claude-agents' ? 'selected' : ''}`}
                onClick={() => setMode('claude-agents')}
              >
                <div className="team-mode-radio" />
                <div className="team-mode-info">
                  <span className="team-mode-label">{t('team.modeClaudeAgents')}</span>
                  <span className="team-mode-desc">{t('team.modeClaudeAgentsDesc')}</span>
                </div>
              </button>
              <button
                className={`team-mode-option ${mode === 'multi-terminal' ? 'selected' : ''}`}
                onClick={() => setMode('multi-terminal')}
              >
                <div className="team-mode-radio" />
                <div className="team-mode-info">
                  <span className="team-mode-label">{t('team.modeMultiTerminal')}</span>
                  <span className="team-mode-desc">{t('team.modeMultiTerminalDesc')}</span>
                </div>
              </button>
            </div>

            {(mode === 'multi-terminal' || mode === 'claude-agents') && (
              <div style={{ marginTop: 16 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8, display: 'block' }}>
                  {t('team.selectTool')}
                </label>
                <select
                  className="team-tool-select"
                  value={toolType}
                  onChange={(e) => setToolType(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    fontSize: 13,
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 6,
                    outline: 'none'
                  }}
                >
                  {availableTools.map((tool) => (
                    <option key={tool.id} value={tool.id}>
                      {tool.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {/* Step 2: Member selection */}
        {step === 2 && (
          <>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8, display: 'block' }}>
              {t('team.selectMembers')} ({selectedRoleIds.size} {t('team.selectedMembers')})
            </label>
            <div className="skill-tabs" style={{ marginBottom: 12 }}>
              <button
                className={`skill-tab ${roleTab === 'system' ? 'active' : ''}`}
                onClick={() => setRoleTab('system')}
              >
                {t('roles.systemRoles') || '系统角色'} ({roles.filter((r) => r.isBuiltin).length})
              </button>
              <button
                className={`skill-tab ${roleTab === 'custom' ? 'active' : ''}`}
                onClick={() => setRoleTab('custom')}
              >
                {t('roles.customRoles') || '自定义角色'} ({roles.filter((r) => !r.isBuiltin).length})
              </button>
            </div>
            <div className="team-member-grid">
              {roles
                .filter((role) => (roleTab === 'system' ? role.isBuiltin : !role.isBuiltin))
                .map((role) => {
                  const isSelected = selectedRoleIds.has(role.id)
                  const roleName = role.nameKey ? t(role.nameKey) || role.name : role.name
                  return (
                    <button
                      key={role.id}
                      className={`team-member-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => toggleRole(role.id)}
                    >
                      {isSelected && <span className="team-member-check">✓</span>}
                      <span className="team-member-icon">{role.icon}</span>
                      <span className="team-member-name">{roleName}</span>
                    </button>
                  )
                })}
            </div>
            {selectedRoleIds.size > 0 && (
              <div className="team-selected-list">
                {Array.from(selectedRoleIds).map((id) => {
                  const role = roles.find((r) => r.id === id)
                  return (
                    <span key={id} className="team-selected-chip">
                      <span className="team-selected-chip-icon">{role?.icon}</span>
                      {role?.name || id}
                    </span>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* Step 3: Task description */}
        {step === 3 && (
          <>
            <div className="form-group">
              <label>{t('team.name')}</label>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder={t('team.namePlaceholder')}
              />
            </div>
            <div className="form-group">
              <label>{t('team.description')}</label>
              <textarea
                className="team-task-textarea"
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder={t('team.descriptionPlaceholder')}
              />
            </div>
          </>
        )}

        {/* Step 4: Review and launch */}
        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 12, background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
                {teamName || t('team.title')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                {taskDesc}
              </div>
              <div style={{ fontSize: 11, color: 'var(--accent-blue)' }}>
                {mode === 'claude-agents'
                  ? `${t('team.modeClaudeAgents')} · ${TOOL_OPTIONS.find((t) => t.id === toolType)?.name}`
                  : `${t('team.modeMultiTerminal')} · ${TOOL_OPTIONS.find((t) => t.id === toolType)?.name}`}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                {t('team.members')} ({selectedRoleIds.size})
              </div>
              <div className="team-selected-list">
                {Array.from(selectedRoleIds).map((id) => {
                  const role = roles.find((r) => r.id === id)
                  return (
                    <span key={id} className="team-selected-chip">
                      <span className="team-selected-chip-icon">{role?.icon}</span>
                      {role?.name || id}
                    </span>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="form-actions" style={{ marginTop: 16 }}>
          {step > 1 && (
            <button className="cancel-btn" onClick={() => setStep((s) => s - 1)}>
              {t('team.prev')}
            </button>
          )}
          {step < 4 && (
            <button
              className="save-btn"
              onClick={() => {
                if (step === 1 && !activeProjectId) {
                  showAlert(t('team.noProject') || '请先选择一个项目')
                  return
                }
                setStep((s) => s + 1)
              }}
              disabled={!canNext()}
              style={!canNext() ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
            >
              {t('team.next')}
            </button>
          )}
          {step === 4 && (
            <button className="save-btn" onClick={handleLaunch}>
              {t('team.launch')}
            </button>
          )}
          <button className="cancel-btn" onClick={handleClose}>
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default TeamCreateModal
