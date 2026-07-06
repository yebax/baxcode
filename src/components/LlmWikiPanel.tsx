import { useState, useEffect } from 'react'
import { useAppStore } from '../store'
import type { WikiDocument, WikiProjectLink } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'

interface LlmWikiPanelProps {
  show: boolean
  onClose: () => void
  selectionMode?: boolean
  initialSelectedIds?: string[]
  onSelect?: (selectedIds: string[]) => void
  readOnly?: boolean
  filterIds?: string[]
}

const LlmWikiPanel = ({ show, onClose, selectionMode, initialSelectedIds, onSelect, readOnly, filterIds }: LlmWikiPanelProps) => {
  const {
    wikiKnowledgeBases, setWikiKnowledgeBases, addWikiKnowledgeBase,
    updateWikiKnowledgeBase,
    activeWikiId, setActiveWiki,
    setWikiProjectLinks,
    activeProjectId, projects
  } = useAppStore()
  const { t } = useI18n()

  const [showDetailModal, setShowDetailModal] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [documents, setDocuments] = useState<WikiDocument[]>([])
  const [projectLinks, setProjectLinks] = useState<WikiProjectLink[]>([])
  const [editingDescription, setEditingDescription] = useState(false)
  const [editDesc, setEditDesc] = useState('')
  const [manageMode, setManageMode] = useState(false)
  const [manageSelected, setManageSelected] = useState<Set<string>>(new Set())

  const activeProject = projects.find((p: any) => p.id === activeProjectId)
  const activeWiki = wikiKnowledgeBases.find((w) => w.id === activeWikiId)

  useEffect(() => {
    if (show) loadWikis()
  }, [show])

  useEffect(() => {
    if (initialSelectedIds) {
      setSelectedIds(new Set(initialSelectedIds))
    }
  }, [initialSelectedIds, show])

  const loadWikis = async () => {
    try {
      const all = await window.electronAPI.llmWiki.getAll()
      setWikiKnowledgeBases(all)
    } catch (error) {
      console.error('Failed to load wikis:', error)
    }
  }

  const handleImport = async () => {
    try {
      const wiki = await window.electronAPI.llmWiki.import()
      if (wiki) {
        addWikiKnowledgeBase(wiki)
        showAlert(t('wiki.importSuccess') || `已导入知识库: ${wiki.name}`)
      }
    } catch (error) {
      console.error('Failed to import wiki:', error)
    }
  }

  const handleDeleteSelected = async () => {
    if (manageSelected.size === 0) return
    const count = manageSelected.size
    for (const id of manageSelected) {
      await window.electronAPI.llmWiki.remove(id)
    }
    const all = await window.electronAPI.llmWiki.getAll()
    setWikiKnowledgeBases(all)
    setManageSelected(new Set())
    setManageMode(false)
    if (activeWikiId && manageSelected.has(activeWikiId)) {
      setActiveWiki(null)
      setShowDetailModal(false)
    }
    showAlert(t('wiki.deletedCount') || `已删除 ${count} 个知识库`)
  }

  const handleOpenDetail = async (wikiId: string) => {
    if (selectionMode) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        if (next.has(wikiId)) next.delete(wikiId)
        else next.add(wikiId)
        return next
      })
      return
    }
    if (manageMode) {
      setManageSelected((prev) => {
        const next = new Set(prev)
        if (next.has(wikiId)) next.delete(wikiId)
        else next.add(wikiId)
        return next
      })
      return
    }
    setActiveWiki(wikiId)
    setShowDetailModal(true)
    try {
      const docs = await window.electronAPI.llmWiki.getDocuments(wikiId)
      setDocuments(docs)

      if (activeProject) {
        const links = await window.electronAPI.llmWiki.getProjectLinks(activeProject.codeDir)
        setProjectLinks(links)
      }
    } catch (error) {
      console.error('Failed to load wiki details:', error)
    }
  }

  const handleLinkToProject = async () => {
    if (!activeWikiId || !activeProjectId || !activeProject) {
      showAlert(t('wiki.noProject') || '请先选择一个项目')
      return
    }
    try {
      const success = await window.electronAPI.llmWiki.linkToProject(
        activeWikiId, activeProjectId, activeProject.codeDir
      )
      if (success) {
        const links = await window.electronAPI.llmWiki.getProjectLinks(activeProject.codeDir)
        setProjectLinks(links)
        setWikiProjectLinks(activeProjectId, links)
        showAlert(t('wiki.linkSuccess') || '知识库已关联到项目')
      }
    } catch (error) {
      console.error('Failed to link wiki:', error)
    }
  }

  const handleUnlinkFromProject = async (wikiId: string) => {
    if (!activeProjectId || !activeProject) return
    try {
      const success = await window.electronAPI.llmWiki.unlinkFromProject(
        wikiId, activeProjectId, activeProject.codeDir
      )
      if (success) {
        const links = await window.electronAPI.llmWiki.getProjectLinks(activeProject.codeDir)
        setProjectLinks(links)
        setWikiProjectLinks(activeProjectId, links)
        showAlert(t('wiki.unlinkSuccess') || '已取消关联')
      }
    } catch (error) {
      console.error('Failed to unlink wiki:', error)
    }
  }

  const handleAddDocument = async () => {
    if (!activeWikiId) return
    try {
      const docs = await window.electronAPI.llmWiki.addDocument(activeWikiId)
      if (docs && docs.length > 0) {
        setDocuments((prev) => [...prev, ...docs])
        loadWikis()
      }
    } catch (error) {
      console.error('Failed to add document:', error)
    }
  }

  const handleRemoveDocument = async (docId: string) => {
    if (!activeWikiId) return
    try {
      const success = await window.electronAPI.llmWiki.removeDocument(activeWikiId, docId)
      if (success) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId))
        loadWikis()
      }
    } catch (error) {
      console.error('Failed to remove document:', error)
    }
  }

  const handleSaveDescription = async () => {
    if (!activeWikiId) return
    try {
      const updated = await window.electronAPI.llmWiki.update(activeWikiId, { description: editDesc })
      if (updated) {
        updateWikiKnowledgeBase(activeWikiId, { description: editDesc })
        setEditingDescription(false)
      }
    } catch (error) {
      console.error('Failed to update description:', error)
    }
  }

  const isLinked = (wikiId: string) => {
    return projectLinks.some((l) => l.wikiId === wikiId)
  }

  const displayWikis = readOnly && filterIds
    ? wikiKnowledgeBases.filter((w) => filterIds.includes(w.id))
    : wikiKnowledgeBases

  if (!show) return null

  return (
    <div className="config-form-overlay" onClick={onClose}>
      <div className="wiki-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wiki-modal-header">
          <h3>📚 {t('wiki.title') || 'LLM Wiki 知识库'}</h3>
          <button className="modal-close-btn" onClick={onClose}>×</button>
        </div>

        <div className="wiki-modal-body">
          {/* 导入按钮 */}
          {!selectionMode && !readOnly && (
            <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'flex-start' }}>
              <button
                className="cancel-btn"
                style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                onClick={handleImport}
              >
                📥 {t('wiki.import') || '导入知识库'}
              </button>
            </div>
          )}

          {/* 选择模式提示 */}
          {selectionMode && (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
              {t('wiki.selectHint') || '点击知识库卡片进行选择'}
            </p>
          )}

          {/* 知识库列表 */}
          {displayWikis.length === 0 ? (
            <div className="wiki-empty">
              <div className="wiki-empty-icon">📚</div>
              <p>{t('wiki.empty') || '暂无知识库'}</p>
              <p className="wiki-empty-hint">{readOnly ? (t('roles.noWikis') || '暂无可用知识库') : (t('wiki.emptyHint') || '导入一个知识库开始使用')}</p>
            </div>
          ) : (
            <div className="wiki-grid">
              {displayWikis.map((wiki) => (
                <div
                  key={wiki.id}
                  className={`wiki-card ${activeWikiId === wiki.id ? 'active' : ''} ${selectionMode && selectedIds.has(wiki.id) ? 'selected' : ''}`}
                  onClick={() => handleOpenDetail(wiki.id)}
                >
                  <div className="wiki-card-header">
                    <span className="wiki-card-icon">📖</span>
                    <span className="wiki-card-name">{wiki.name}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {manageMode && (
                        <span className={`skill-check ${manageSelected.has(wiki.id) ? 'checked' : ''}`}>
                          {manageSelected.has(wiki.id) ? '✓' : ''}
                        </span>
                      )}
                      {selectionMode && selectedIds.has(wiki.id) && (
                        <span className="wiki-linked-badge">✓</span>
                      )}
                      {!selectionMode && !manageMode && activeProjectId && isLinked(wiki.id) && (
                        <span className="wiki-linked-badge">已关联</span>
                      )}
                    </div>
                  </div>
                  {wiki.description && (
                    <p className="wiki-card-desc">{wiki.description}</p>
                  )}
                  <div className="wiki-card-meta">
                    <span>📄 {wiki.docCount} {t('wiki.documents') || '文档'}</span>
                    <span className="wiki-card-date">{new Date(wiki.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 知识库详情弹窗 */}
        {showDetailModal && activeWiki && (
          <div className="config-form-overlay" onClick={() => setShowDetailModal(false)}>
            <div className="wiki-detail-modal" onClick={(e) => e.stopPropagation()}>
              <div className="wiki-detail-header">
                <h4>📖 {activeWiki.name}</h4>
                <button className="modal-close-btn" onClick={() => setShowDetailModal(false)}>×</button>
              </div>

              <div className="wiki-detail-body">
                {/* 描述 */}
                <div className="wiki-detail-section">
                  <label>{t('wiki.description') || '描述'}</label>
                  {readOnly ? (
                    <p className="wiki-desc-text">{activeWiki.description || '-'}</p>
                  ) : editingDescription ? (
                    <div className="wiki-edit-desc">
                      <textarea
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        rows={3}
                      />
                      <div className="wiki-edit-actions">
                        <button className="save-btn" onClick={handleSaveDescription}>{t('common.save') || '保存'}</button>
                        <button className="cancel-btn" onClick={() => setEditingDescription(false)}>{t('common.cancel') || '取消'}</button>
                      </div>
                    </div>
                  ) : (
                    <p
                      className="wiki-desc-text"
                      onClick={() => { setEditDesc(activeWiki.description); setEditingDescription(true) }}
                    >
                      {activeWiki.description || t('wiki.clickToEdit') || '点击添加描述...'}
                    </p>
                  )}
                </div>

                {/* 文档列表 */}
                <div className="wiki-detail-section">
                  <div className="wiki-docs-header">
                    <label>{t('wiki.documents') || '文档'} ({documents.length})</label>
                    {!readOnly && (
                      <button className="action-btn small" onClick={handleAddDocument}>
                        + {t('wiki.addDoc') || '添加文档'}
                      </button>
                    )}
                  </div>
                  {documents.length === 0 ? (
                    <p className="wiki-docs-empty">{t('wiki.noDocs') || '暂无文档'}</p>
                  ) : (
                    <div className="wiki-docs-list">
                      {documents.map((doc) => (
                        <div key={doc.id} className="wiki-doc-item">
                          <div className="wiki-doc-info">
                            <span className="wiki-doc-title">📄 {doc.title}</span>
                            {doc.summary && <span className="wiki-doc-summary">{doc.summary}</span>}
                          </div>
                          {!readOnly && (
                            <button
                              className="wiki-doc-remove"
                              onClick={() => handleRemoveDocument(doc.id)}
                              title={t('wiki.removeDoc') || '移除文档'}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 添加此知识库 */}
                {!readOnly && (
                  <div className="wiki-detail-section">
                    <label>{t('wiki.addToProject') || '添加此知识库'}</label>
                    <div className="wiki-link-actions">
                      {isLinked(activeWiki.id) ? (
                        <div className="wiki-linked-info">
                          <span className="wiki-linked-status">✅ {t('wiki.linked') || '已关联到当前项目'}</span>
                          <button
                            className="action-btn danger"
                            onClick={() => handleUnlinkFromProject(activeWiki.id)}
                          >
                            {t('wiki.unlink') || '取消关联'}
                          </button>
                        </div>
                      ) : (
                        <button className="action-btn primary" onClick={handleLinkToProject}>
                          🔗 {t('wiki.link') || '关联到当前项目'}
                        </button>
                      )}
                      <p className="wiki-link-hint">
                        {t('wiki.linkHint') || '关联后，AI工具可通过 .wiki-context.md 只读访问知识库内容'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {/* 底部按钮 */}
        <div className="form-actions" style={{ marginTop: 12 }}>
          {selectionMode ? (
            <>
              <button
                className="save-btn"
                onClick={() => {
                  if (onSelect) onSelect(Array.from(selectedIds))
                  onClose()
                }}
              >
                {t('common.confirm') || '确认选择'}
              </button>
              <button className="cancel-btn" style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }} onClick={onClose}>
                {t('common.cancel') || '取消'}
              </button>
            </>
          ) : manageMode ? (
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
          ) : (
            <>
              {!readOnly && (
                <button
                  className="cancel-btn"
                  style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                  onClick={() => window.electronAPI.llmWiki.openDir()}
                >
                  {t('wiki.openDir') || '打开目录'}
                </button>
              )}
              {!readOnly && displayWikis.length > 0 && (
                <button
                  className="cancel-btn"
                  style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                  onClick={() => setManageMode(true)}
                >
                  {t('wiki.manage') || '管理'}
                </button>
              )}
              <button
                className="cancel-btn"
                style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
                onClick={onClose}
              >
                {t('common.close') || '关闭'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default LlmWikiPanel
