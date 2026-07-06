import { useState, useEffect } from 'react'
import { useAppStore } from '../store'
import type { Workflow, WorkflowStep, WorkflowParam } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'

interface WorkflowPanelProps {
  show: boolean
  onClose: () => void
  selectionMode?: boolean
  initialSelectedIds?: string[]
  onSelect?: (selectedIds: string[]) => void
  readOnly?: boolean
  filterIds?: string[]
}

const WorkflowPanel = ({ show, onClose, selectionMode, initialSelectedIds, onSelect, readOnly, filterIds }: WorkflowPanelProps) => {
  const { workflows, setWorkflows, activeProjectId, projects } = useAppStore()
  const { t } = useI18n()
  const [selectedWorkflow, setSelectedWorkflow] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showExecuteModal, setShowExecuteModal] = useState(false)
  const [executeParams, setExecuteParams] = useState<Record<string, string>>({})
  const [importingFile, setImportingFile] = useState(false)
  const [activeTab, setActiveTab] = useState<'system' | 'custom'>('system')
  const [manageMode, setManageMode] = useState(false)
  const [manageSelected, setManageSelected] = useState<Set<string>>(new Set())

  // Auto-load workflows when panel opens
  useEffect(() => {
    if (!show) return
    window.electronAPI.workflow.getAll()
      .then((all) => setWorkflows(all))
      .catch((error) => console.error('Failed to load workflows:', error))
  }, [show, setWorkflows])

  useEffect(() => {
    if (initialSelectedIds) {
      setSelectedIds(new Set(initialSelectedIds))
    }
  }, [initialSelectedIds, show])

  useEffect(() => {
    if (!show) {
      setSelectedWorkflow(null)
      setManageMode(false)
      setManageSelected(new Set())
      setActiveTab('system')
    }
  }, [show])

  if (!show) return null

  const activeProject = projects.find((p: any) => p.id === activeProjectId)
  const builtinWorkflows = workflows.filter((w) => w.isBuiltin !== false)
  const customWorkflows = workflows.filter((w) => w.isBuiltin === false)
  const displayWorkflows = activeTab === 'system' ? builtinWorkflows : customWorkflows
  const listWorkflows = readOnly && filterIds
    ? workflows.filter((w) => filterIds.includes(w.id))
    : displayWorkflows

  const toggleManage = (id: string) => {
    setManageSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleDeleteSelected = async () => {
    if (manageSelected.size === 0) return
    const count = manageSelected.size
    for (const id of manageSelected) {
      await window.electronAPI.workflow.delete(id)
    }
    const all = await window.electronAPI.workflow.getAll()
    setWorkflows(all)
    setManageSelected(new Set())
    setManageMode(false)
    if (selectedWorkflow && manageSelected.has(selectedWorkflow)) {
      setSelectedWorkflow(null)
    }
    showAlert(t('workflow.deletedCount') || `已删除 ${count} 个工作流`)
  }

  const handleExecute = async () => {
    if (!selectedWorkflow) return
    if (!activeProjectId) {
      showAlert(t('project.messages.noProject') || '请先创建或选择项目')
      return
    }

    const workflow = workflows.find((w: Workflow) => w.id === selectedWorkflow)
    if (!workflow) return

    const missingParams = workflow.params
      .filter((p: any) => p.required && !executeParams[p.name])
      .map((p: any) => p.name)

    if (missingParams.length > 0) {
      showAlert(t('workflow.missingParams') || `请填写必填参数: ${missingParams.join(', ')}`)
      return
    }

    const params = {
      ...executeParams,
      projectDir: executeParams.projectDir || activeProject?.codeDir || ''
    }

    try {
      const execution = await window.electronAPI.workflow.execute(selectedWorkflow, params)
      if (execution) {
        showAlert(t('workflow.executeSuccess') || '工作流 JS 脚本已生成到项目 .baxcode/workflows 目录')
        setShowExecuteModal(false)
        setExecuteParams({})
      }
    } catch (error) {
      console.error('Failed to execute workflow:', error)
      showAlert(t('workflow.executeFailed') || '生成工作流 JS 脚本失败')
    }
  }

  const handleImportFile = async () => {
    setImportingFile(true)
    try {
      const result = await window.electronAPI.workflow.importFromFile()
      if (!result) return
      const all = await window.electronAPI.workflow.getAll()
      setWorkflows(all)
      showAlert(t('workflow.importSuccess') || `已导入工作流：${result.name}`)
    } catch {
      showAlert(t('workflow.importFailed') || '导入失败')
    } finally {
      setImportingFile(false)
    }
  }

  const handleOpenDir = () => {
    window.electronAPI.workflow.openDir()
  }

  const selected = workflows.find((w: Workflow) => w.id === selectedWorkflow)

  // Detail view
  if (selected && !manageMode && !selectionMode) {
    return (
      <div className="config-form-overlay" onClick={onClose}>
        <div className="skill-modal" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '4px 10px', fontSize: 12 }}
              onClick={() => setSelectedWorkflow(null)}
            >
              ← {t('common.back') || '返回'}
            </button>
            <h3 className="skill-modal-title" style={{ margin: 0 }}>{selected.name}</h3>
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>{selected.description}</p>

          {selected.script ? (
            <div className="workflow-section" style={{ flex: 1, overflowY: 'auto' }}>
              <h5>{t('workflow.script') || '工作流脚本'}</h5>
              <pre
                style={{
                  background: 'var(--bg-secondary)',
                  padding: 12,
                  borderRadius: 6,
                  fontSize: 12,
                  lineHeight: 1.5,
                  overflow: 'auto',
                  maxHeight: 360,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all'
                }}
              >
                <code>{selected.script}</code>
              </pre>
            </div>
          ) : (
            <>
              <div className="workflow-section" style={{ flex: 1, overflowY: 'auto' }}>
                <h5>{t('workflow.steps') || '执行步骤'}</h5>
                <div className="workflow-steps">
                  {selected.steps.map((step: WorkflowStep, index: number) => (
                    <div key={step.id} className="workflow-step">
                      <div className="workflow-step-number">{index + 1}</div>
                      <div className="workflow-step-info">
                        <span className="workflow-step-name">{step.name}</span>
                        <span className="workflow-step-role">
                          {step.role} · {step.tool}
                        </span>
                      </div>
                      {step.dependsOn && step.dependsOn.length > 0 && (
                        <span className="workflow-step-deps">
                          {t('workflow.dependsOn') || '依赖'}: {step.dependsOn.join(', ')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="workflow-section">
                <h5>{t('workflow.output') || '输出'}</h5>
                <div className="workflow-output">
                  <span>{selected.output.name}</span>
                  <span className="workflow-output-files">
                    {selected.output.files.join(', ')}
                  </span>
                </div>
              </div>
            </>
          )}

          <div className="form-actions" style={{ marginTop: 12 }}>
            {!readOnly && (
              <button
                className="save-btn"
                onClick={() => {
                  if (!activeProjectId) {
                    showAlert(t('project.messages.noProject') || '请先创建或选择项目')
                    return
                  }
                  const params: Record<string, string> = {}
                  selected.params.forEach((p: WorkflowParam) => {
                    if (p.default !== undefined) {
                      params[p.name] = String(p.default)
                    }
                  })
                  if (activeProject) {
                    params.projectDir = activeProject.codeDir
                  }
                  setExecuteParams(params)
                  setShowExecuteModal(true)
                }}
              >
                {t('workflow.execute') || '添加到项目'}
              </button>
            )}
            <button className="cancel-btn" onClick={() => setSelectedWorkflow(null)}>
              {t('common.back') || '返回'}
            </button>
          </div>
        </div>

        {/* 执行参数弹窗 */}
        {showExecuteModal && (
          <div className="config-form-overlay" onClick={() => setShowExecuteModal(false)}>
            <div className="workflow-execute-modal" onClick={(e) => e.stopPropagation()}>
              <h4 style={{ margin: '0 0 16px 0' }}>
                {t('workflow.executeTitle') || '添加工作流到项目'}: {selected.name}
              </h4>

              <div className="workflow-params">
                {selected.params.map((param: WorkflowParam) => (
                  <div key={param.name} className="workflow-param">
                    <label>
                      {param.description}
                      {param.required && <span className="required">*</span>}
                    </label>
                    <input
                      type="text"
                      value={executeParams[param.name] || ''}
                      onChange={(e) => setExecuteParams({
                        ...executeParams,
                        [param.name]: e.target.value
                      })}
                      placeholder={param.required ? t('workflow.required') || '必填' : t('workflow.optional') || '可选'}
                    />
                  </div>
                ))}
              </div>

              <div className="form-actions" style={{ marginTop: 16 }}>
                <button className="save-btn" onClick={handleExecute}>
                  {t('workflow.startExecute') || '确认添加'}
                </button>
                <button className="cancel-btn" onClick={() => setShowExecuteModal(false)}>
                  {t('common.cancel') || '取消'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // List view
  return (
    <div className="config-form-overlay" onClick={onClose}>
      <div className="skill-modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="skill-modal-title">
          {t('workflow.title')}
        </h3>

        {/* Tabs */}
        {!readOnly && (
          <div className="skill-tabs">
            <button
              className={`skill-tab ${activeTab === 'system' ? 'active' : ''}`}
              onClick={() => { setActiveTab('system'); setManageMode(false); setManageSelected(new Set()) }}
            >
              {t('workflow.systemWorkflows') || '系统工作流'} ({builtinWorkflows.length})
            </button>
            <button
              className={`skill-tab ${activeTab === 'custom' ? 'active' : ''}`}
              onClick={() => { setActiveTab('custom'); setManageMode(false); setManageSelected(new Set()) }}
            >
              {t('workflow.customWorkflows') || '自定义工作流'} ({customWorkflows.length})
            </button>
          </div>
        )}

        {selectionMode && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
            {t('workflow.selectHint') || '点击工作流卡片进行选择'}
          </p>
        )}

        {/* Import button for custom tab */}
        {activeTab === 'custom' && !manageMode && !selectionMode && !readOnly && (
          <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'flex-start' }}>
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={handleImportFile}
              disabled={importingFile}
            >
              {importingFile ? (t('workflow.importing') || '导入中...') : (t('workflow.importFile') || '导入 .js 文件')}
            </button>
          </div>
        )}

        <div className="skill-grid">
          {listWorkflows.map((workflow) => (
            <button
              key={workflow.id}
              className={`skill-card ${
                selectionMode && selectedIds.has(workflow.id) ? 'selected' :
                manageMode && manageSelected.has(workflow.id) ? 'selected' : ''
              }`}
              onClick={() => {
                if (selectionMode) {
                  setSelectedIds((prev) => {
                    const next = new Set(prev)
                    if (next.has(workflow.id)) next.delete(workflow.id)
                    else next.add(workflow.id)
                    return next
                  })
                } else if (manageMode) {
                  toggleManage(workflow.id)
                } else {
                  setSelectedWorkflow(workflow.id)
                }
              }}
            >
              <div className="skill-card-header">
                <span className="skill-card-name">{workflow.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {manageMode && !workflow.isBuiltin && (
                    <span className={`skill-check ${manageSelected.has(workflow.id) ? 'checked' : ''}`}>
                      {manageSelected.has(workflow.id) ? '✓' : ''}
                    </span>
                  )}
                  {selectionMode && (
                    <span className={`skill-check ${selectedIds.has(workflow.id) ? 'checked' : ''}`}>
                      {selectedIds.has(workflow.id) ? '✓' : ''}
                    </span>
                  )}
                </div>
              </div>
              <p className="skill-card-desc">{workflow.description}</p>
              <div className="skill-card-tags">
                <span className="skill-tag">v{workflow.version}</span>
                <span className="skill-tag">{workflow.steps.length} {t('workflow.steps') || '步骤'}</span>
              </div>
            </button>
          ))}
          {listWorkflows.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-secondary)', padding: 20, fontSize: 13 }}>
              {readOnly
                ? (t('roles.noWorkflows') || '暂无可用工作流')
                : activeTab === 'custom'
                  ? (t('workflow.noCustomWorkflows') || '暂无自定义工作流')
                  : (t('workflow.noWorkflows') || '暂无工作流')}
            </div>
          )}
        </div>

        <div className="form-actions">
          {selectionMode && (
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
          )}
          {!selectionMode && activeTab === 'custom' && !manageMode && !readOnly && (
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={handleOpenDir}
            >
              {t('workflow.openDir') || '打开目录'}
            </button>
          )}
          {!selectionMode && activeTab === 'custom' && !manageMode && customWorkflows.length > 0 && !readOnly && (
            <button
              className="cancel-btn"
              style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }}
              onClick={() => setManageMode(true)}
            >
              {t('workflow.manage') || '管理'}
            </button>
          )}
          {!selectionMode && activeTab === 'custom' && manageMode && !readOnly && (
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
          {!selectionMode && (
            <button className="cancel-btn" style={{ minWidth: 'auto', padding: '8px 16px', fontSize: 14 }} onClick={onClose}>
              {t('common.close') || '关闭'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default WorkflowPanel
