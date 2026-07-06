import { useState } from 'react'
import { useAppStore } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'
import TeamCreateModal from './TeamCreateModal'

const TeamPanel = () => {
  const { teams, activeTeamId, activeProjectId, setActiveTeam, removeTeam } = useAppStore()
  const { t } = useI18n()
  const [showCreateModal, setShowCreateModal] = useState(false)

  const projectTeams = activeProjectId
    ? teams.filter((team) => team.projectId === activeProjectId)
    : []
  const activeTeam = projectTeams.find((team) => team.id === activeTeamId) || projectTeams[0]

  const handleCreateTeam = () => {
    if (!activeProjectId) {
      showAlert(t('team.noProject'))
      return
    }
    setShowCreateModal(true)
  }

  const handleStopTeam = async (teamId: string) => {
    try {
      await window.electronAPI.team.stop(teamId)
      setActiveTeam(null)
    } catch (error) {
      console.error('Failed to stop team:', error)
    }
  }

  const handleDissolveTeam = async (teamId: string) => {
    try {
      await window.electronAPI.team.dissolve(teamId)
      removeTeam(teamId)
    } catch (error) {
      console.error('Failed to dissolve team:', error)
    }
  }

  return (
    <>
      <div className="team-panel">
        <button
          className="team-header"
          onClick={activeTeam ? undefined : handleCreateTeam}
        >
          <div className="team-title">
            <span className="team-icon">👥</span>
            <span className="team-name">{t('team.title')}</span>
          </div>
          {activeTeam ? (
            <span className="team-active-badge">
              {t(`team.status${activeTeam.status.charAt(0).toUpperCase() + activeTeam.status.slice(1)}`) || activeTeam.status}
            </span>
          ) : (
            <span
              className="skills-count"
              style={{ cursor: 'pointer' }}
              onClick={(e) => {
                e.stopPropagation()
                handleCreateTeam()
              }}
            >
              +
            </span>
          )}
        </button>

        {activeTeam && (
          <>
            <div className="team-members-list">
              {activeTeam.members.map((member) => (
                <div key={member.roleId} className="team-member-row">
                  <span className="team-member-row-icon">{member.icon}</span>
                  <span className="team-member-row-name">{member.roleName}</span>
                  <span className={`team-status-dot ${member.status}`} />
                </div>
              ))}
            </div>
            <div className="team-actions">
              {activeTeam.status === 'running' && (
                <button
                  className="team-action-btn"
                  onClick={() => handleStopTeam(activeTeam.id)}
                >
                  {t('team.stop')}
                </button>
              )}
              <button
                className="team-action-btn danger"
                onClick={() => handleDissolveTeam(activeTeam.id)}
              >
                {t('team.dissolve')}
              </button>
            </div>
          </>
        )}
      </div>

      <TeamCreateModal
        show={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </>
  )
}

export default TeamPanel
