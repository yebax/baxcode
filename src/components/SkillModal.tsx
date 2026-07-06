import { useState, useEffect } from 'react'
import { marked } from 'marked'
import { useAppStore } from '../store'
import type { Skill } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'

interface SkillModalProps {
  show: boolean
  onClose: () => void
  roleId?: string
  selectionMode?: boolean
  initialSelectedIds?: string[]
  onDeploy?: (selectedSkillIds: string[]) => void
  onSelect?: (selectedSkillIds: string[]) => void
}

const SkillModal = ({ show, onClose, roleId, selectionMode, initialSelectedIds, onDeploy, onSelect }: SkillModalProps) => {
  const { skills, roleSkills, setRoleSkills, setSkills } = useAppStore()
  const { t } = useI18n()

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [roleSkillList, setRoleSkillList] = useState<Skill[]>([])
  const [activeTab, setActiveTab] = useState<'system' | 'custom'>('system')
  const [importingFile, setImportingFile] = useState(false)
  const [importingDir, setImportingDir] = useState(false)
  const [importingZip, setImportingZip] = useState(false)
  const [detailSkill, setDetailSkill] = useState<Skill | null>(null)
  const [detailContent, setDetailContent] = useState('')
  const [manageMode, setManageMode] = useState(false)
  const [manageSelected, setManageSelected] = useState<Set<string>>(new Set())

  const isSelectionMode = selectionMode
  const builtinSkills = skills.filter((s) => s.isBuiltin)
  const customSkills = skills.filter((s) => !s.isBuiltin)

  useEffect(() => {
    if (!show) return
    setDetailSkill(null)
    setDetailContent('')
    setManageMode(false)
    setManageSelected(new Set())
    if (initialSelectedIds) {
      setSelectedIds(new Set(initialSelectedIds))
    } else if (roleId) {
      window.electronAPI.skill.getForRole(roleId).then((list: Skill[]) => {
        setRoleSkillList(list)
        setSelectedIds(new Set(list.map((s) => s.id)))
      })
    } else {
      setSelectedIds(new Set())
    }
  }, [show, roleId, initialSelectedIds])

  useEffect(() => {
    if (roleId && roleSkills[roleId] && !initialSelectedIds) {
      setSelectedIds(new Set(roleSkills[roleId]))
    }
  }, [roleId, roleSkills, initialSelectedIds])

  const displaySkills = roleId
    ? roleSkillList
    : activeTab === 'system'
      ? builtinSkills
      : customSkills

  const toggleSkill = (id: string) => {
    if (!isSelectionMode) return
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleManage = (id: string) => {
    setManageSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSkillClick = async (skill: Skill) => {
    if (isSelectionMode) {
      toggleSkill(skill.id)
      return
    }
    if (manageMode) {
      toggleManage(skill.id)
      return
    }
    try {
      const content = await window.electronAPI.skill.getContent(skill.id)
      setDetailSkill(skill)
      setDetailContent(content || skill.description)
    } catch {
      setDetailSkill(skill)
      setDetailContent(skill.description)
    }
  }

  const handleDeleteSelected = async () => {
    if (manageSelected.size === 0) return
    const count = manageSelected.size
    for (const id of manageSelected) {
      await window.electronAPI.skill.deleteCustom(id)
    }
    const all = await window.electronAPI.skill.getAll()
    setSkills(all)
    setManageSelected(new Set())
    setManageMode(false)
    showAlert(t('skills.deletedCount') || `已删除 ${count} 个技能`)
  }

  const handleDeploy = async () => {
    const ids = Array.from(selectedIds)
    if (roleId) {
      setRoleSkills(roleId, ids)
    }
    if (onSelect) {
      onSelect(ids)
    } else if (onDeploy) {
      onDeploy(ids)
    }
    onClose()
  }

  const handleImportFile = async () => {
    setImportingFile(true)
    try {
      const result = await window.electronAPI.skill.importFromFile()
      if (!result) return // dialog canceled
      const all = await window.electronAPI.skill.getAll()
      setSkills(all)
      setActiveTab('custom')
      showAlert(t('skills.importSuccess') || `已导入技能: ${result.name}`)
    } catch {
      showAlert(t('skills.importFailed') || '导入失败')
    } finally {
      setImportingFile(false)
    }
  }

  const handleImportZip = async () => {
    setImportingZip(true)
    try {
      const results = await window.electronAPI.skill.importFromZip()
      if (!results) return // dialog canceled
      if (results.length > 0) {
        const all = await window.electronAPI.skill.getAll()
        setSkills(all)
        setActiveTab('custom')
        showAlert(t('skills.importZipSuccess') || `已导入 ${results.length} 个技能`)
      } else {
        showAlert(t('skills.importZipEmpty') || 'ZIP 包中未找到有效的 SKILL.md 文件')
      }
    } catch {
      showAlert(t('skills.importFailed') || '导入失败')
    } finally {
      setImportingZip(false)
    }
  }

  const handleImportDir = async () => {
    setImportingDir(true)
    try {
      const results = await window.electronAPI.skill.importFromDir()
      if (!results) return // dialog canceled
      if (results.length > 0) {
        const all = await window.electronAPI.skill.getAll()
        setSkills(all)
        setActiveTab('custom')
        showAlert(t('skills.importDirSuccess') || `已导入 ${results.length} 个技能`)
      } else {
        showAlert(t('skills.importDirEmpty') || '目录中未找到有效的 SKILL.md 文件')
      }
    } catch {
      showAlert(t('skills.importFailed') || '导入失败')
    } finally {
      setImportingDir(false)
    }
  }

  if (!show) return null

  // Detail view
  if (detailSkill && !isSelectionMode) {
    return (
      <div className="config-form-overlay" onClick={onClose}>
        <div className="skill-modal" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '4px 10px', fontSize: 12 }}
              onClick={() => { setDetailSkill(null); setDetailContent('') }}
            >
              ← {t('common.back') || '返回'}
            </button>
            <h3 className="skill-modal-title" style={{ margin: 0 }}>{detailSkill.name}</h3>
          </div>

          <div style={{ marginBottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {detailSkill.tags.map((tag) => (
              <span key={tag} className="skill-tag">{tag}</span>
            ))}
            {!detailSkill.isBuiltin && (
              <span className="skill-tag" style={{ background: 'rgba(155, 89, 182, 0.12)', color: '#9b59b6' }}>custom</span>
            )}
          </div>

          {detailSkill.description && (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>{detailSkill.description}</p>
          )}

          <div
            className="skill-detail-content"
            dangerouslySetInnerHTML={{ __html: marked.parse(detailContent || '（无内容）') as string }}
          />

          <div className="form-actions" style={{ marginTop: 12 }}>
            {!detailSkill.isBuiltin && (
              <button
                className="cancel-btn"
                style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                onClick={() => window.electronAPI.skill.openSkillDir(detailSkill.id)}
              >
                {t('skills.openDir') || '打开目录'}
              </button>
            )}
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={() => { setDetailSkill(null); setDetailContent('') }}
            >
              {t('common.back') || '返回'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // List view
  return (
    <div className="config-form-overlay" onClick={onClose}>
      <div className="skill-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="skill-modal-title">
          {roleId ? t('skills.roleSkills') : t('skills.title')}
        </h3>

        {/* Tabs */}
        {!roleId && (
          <div className="skill-tabs">
            <button
              className={`skill-tab ${activeTab === 'system' ? 'active' : ''}`}
              onClick={() => { setActiveTab('system'); setManageMode(false); setManageSelected(new Set()) }}
            >
              {t('skills.systemSkills') || '系统技能'} ({builtinSkills.length})
            </button>
            <button
              className={`skill-tab ${activeTab === 'custom' ? 'active' : ''}`}
              onClick={() => { setActiveTab('custom'); setManageMode(false); setManageSelected(new Set()) }}
            >
              {t('skills.customSkills') || '自定义技能'} ({customSkills.length})
            </button>
          </div>
        )}

        {isSelectionMode && (
          <p className="skill-modal-desc">{t('skills.selectHint')}</p>
        )}

        {/* Import buttons for custom tab */}
        {activeTab === 'custom' && !isSelectionMode && !manageMode && (
          <div style={{ marginBottom: 10, display: 'flex', gap: 8 }}>
            <button
              className="cancel-btn"
              style={{ flex: 1, justifyContent: 'center', fontSize: 14 }}
              onClick={handleImportFile}
              disabled={importingFile || importingDir || importingZip}
            >
              {importingFile
                ? (t('skills.importing') || '导入中...')
                : (t('skills.importFile') || '导入 SKILL.md')}
            </button>
            <button
              className="cancel-btn"
              style={{ flex: 1, justifyContent: 'center', fontSize: 14 }}
              onClick={handleImportDir}
              disabled={importingFile || importingDir || importingZip}
            >
              {importingDir
                ? (t('skills.importing') || '导入中...')
                : (t('skills.importDir') || '导入目录')}
            </button>
            <button
              className="cancel-btn"
              style={{ flex: 1, justifyContent: 'center', fontSize: 14 }}
              onClick={handleImportZip}
              disabled={importingFile || importingDir || importingZip}
            >
              {importingZip
                ? (t('skills.importing') || '导入中...')
                : (t('skills.importZip') || '导入 .zip')}
            </button>
          </div>
        )}

        <div className="skill-grid">
          {displaySkills.map((skill) => (
            <button
              key={skill.id}
              className={`skill-card ${
                isSelectionMode && selectedIds.has(skill.id) ? 'selected' :
                manageMode && manageSelected.has(skill.id) ? 'selected' : ''
              }`}
              onClick={() => handleSkillClick(skill)}
            >
              <div className="skill-card-header">
                <span className="skill-card-name">{skill.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {manageMode && !skill.isBuiltin && (
                    <span className={`skill-check ${manageSelected.has(skill.id) ? 'checked' : ''}`}>
                      {manageSelected.has(skill.id) ? '✓' : ''}
                    </span>
                  )}
                  {isSelectionMode && (
                    <span className={`skill-check ${selectedIds.has(skill.id) ? 'checked' : ''}`}>
                      {selectedIds.has(skill.id) ? '✓' : ''}
                    </span>
                  )}
                </div>
              </div>
              <p className="skill-card-desc">{skill.description}</p>
              <div className="skill-card-tags">
                {skill.tags.map((tag) => (
                  <span key={tag} className="skill-tag">{tag}</span>
                ))}
                {!skill.isBuiltin && (
                  <span className="skill-tag" style={{ background: 'rgba(155, 89, 182, 0.12)', color: '#9b59b6' }}>
                    custom
                  </span>
                )}
              </div>
            </button>
          ))}
          {displaySkills.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-secondary)', padding: 20, fontSize: 13 }}>
              {activeTab === 'custom'
                ? (t('skills.noCustomSkills') || '暂无自定义技能，通过上方按钮导入')
                : t('skills.noSkills')}
            </div>
          )}
        </div>

        <div className="form-actions">
          {isSelectionMode && (
            <button
              className="save-btn"
              onClick={handleDeploy}
            >
              {t('skills.confirmSelection') || '确认选择'}
            </button>
          )}
          {activeTab === 'custom' && !isSelectionMode && manageMode && (
            <>
              <button
                className="cancel-btn danger"
                style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                onClick={handleDeleteSelected}
                disabled={manageSelected.size === 0}
              >
                {t('common.delete') || '删除'} ({manageSelected.size})
              </button>
              <button
                className="cancel-btn"
                style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                onClick={() => { setManageMode(false); setManageSelected(new Set()) }}
              >
                {t('common.cancel') || '取消'}
              </button>
            </>
          )}
          {activeTab === 'custom' && !isSelectionMode && !manageMode && (
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={() => window.electronAPI.skill.openDir()}
            >
              {t('skills.openDir') || '打开目录'}
            </button>
          )}
          {activeTab === 'custom' && !isSelectionMode && !manageMode && customSkills.length > 0 && (
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={() => setManageMode(true)}
            >
              {t('skills.manage') || '管理'}
            </button>
          )}
          <button className="cancel-btn" style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }} onClick={onClose}>
            {t('common.close') || '关闭'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default SkillModal
