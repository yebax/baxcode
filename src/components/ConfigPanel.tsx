import { useState } from 'react'
import { useAppStore } from '../store'
import { useI18n } from '../locales'
import { showAlert } from './AlertModal'
import { HERMES_AVATAR } from '../assets/icons'

interface BackendFormData {
  name: string
  provider: string
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string
  defaultModel: string
  contextWindow: number
}

// 供应商预设
const PROVIDERS = [
  {
    key: 'mimo', name: '小米 xiaomi MIMO',
    openaiUrl: 'https://api.mimomimo.com/v1',
    anthropicUrl: 'https://api.xiaomimimo.com/anthropic',
    website: 'https://platform.xiaomimimo.com/console/api-keys',
    websiteLabel: 'MIMO 官网 - 获取 API Key'
  },
  {
    key: 'mimo-coding', name: '小米 xiaomi MIMO Coding Plan',
    openaiUrl: 'https://token-plan-cn.xiaomimimo.com/v1',
    anthropicUrl: 'https://token-plan-cn.xiaomimimo.com/anthropic',
    website: 'https://platform.xiaomimimo.com/console/plan-manage',
    websiteLabel: 'MIMO 官网 - 获取 API Key'
  },
  {
    key: 'deepseek', name: '深度求索 DeepSeek',
    openaiUrl: 'https://api.deepseek.com/v1',
    anthropicUrl: 'https://api.deepseek.com/anthropic',
    website: 'https://platform.deepseek.com/api_keys',
    websiteLabel: 'DeepSeek 平台 - 申请 API Key'
  },
  {
    key: 'kimi', name: '月之暗面 Kimi',
    openaiUrl: 'https://api.moonshot.cn/v1',
    anthropicUrl: 'https://api.moonshot.cn/v1',
    website: 'https://platform.moonshot.cn/console/api-keys',
    websiteLabel: 'Kimi 平台 - 创建 API Key'
  },
  {
    key: 'kimi-coding', name: '月之暗面 Kimi Coding Plan',
    openaiUrl: 'https://api.kimi.com/coding/v1',
    anthropicUrl: 'https://api.kimi.com/coding/',
    website: 'https://www.kimi.com/code/console',
    websiteLabel: 'Kimi 官网 - 获取 Coding Plan'
  },
  {
    key: 'aliyun', name: '阿里云百炼',
    openaiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    anthropicUrl: 'https://dashscope.aliyuncs.com/apps/anthropic',
    website: 'https://bailian.console.aliyun.com/#/api-key',
    websiteLabel: '阿里云百炼 - 获取 API Key'
  },
    {
    key: 'aliyun', name: '阿里云百炼 Token Plan(团队版)',
    openaiUrl: 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
    anthropicUrl: 'https://token-plan.cn-beijing.maas.aliyuncs.com/apps/anthropic',
    website: 'https://tokenplan-enterprise.bailian.console.aliyun.com/',
    websiteLabel: '阿里云百炼 Token Plan(团队版) - 获取 API Key'
  },
  {
    key: 'volcengine', name: '火山引擎 方舟 API',
    openaiUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    anthropicUrl: 'https://ark.cn-beijing.volces.com/api/compatible',
    website: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
    websiteLabel: '方舟 API 火山引擎 - 获取 API Key'
  },
    {
    key: 'volcengine', name: '火山引擎 方舟 Agent Plan ',
    openaiUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3',
    anthropicUrl: 'https://ark.cn-beijing.volces.com/api/plan',
    website: 'https://console.volcengine.com/ark/region:ark+cn-beijing/openManagement',
    websiteLabel: '方舟 Agent Plan 火山引擎 - 获取 API Key'
  },
  {
    key: 'siliconflow', name: '硅基流动 SiliconFlow',
    openaiUrl: 'https://api.siliconflow.cn/v1',
    anthropicUrl: 'https://api.siliconflow.cn/v1',
    website: 'https://cloud.siliconflow.cn/account/ak',
    websiteLabel: 'SiliconFlow - 获取 API Key'
  },
  {
    key: 'xfyun-astron', name: '讯飞星辰 MaaS · Astron Token Plan',
    openaiUrl: 'https://maas-token-api.cn-huabei-1.xf-yun.com/v2',
    anthropicUrl: 'https://maas-token-api.cn-huabei-1.xf-yun.com/anthropic',
    website: 'https://www.xfyun.cn/doc/spark/TokenPlan.html',
    websiteLabel: '讯飞星辰 - Token Plan 说明'
  },
  {
    key: 'custom', name: '自定义',
    openaiUrl: '',
    anthropicUrl: '',
    website: '',
    websiteLabel: ''
  }
]

const defaultFormData: BackendFormData = {
  name: '',
  provider: 'custom',
  openaiBaseUrl: '',
  anthropicBaseUrl: '',
  apiKey: '',
  defaultModel: '',
  contextWindow: 1000000
}

const TOOLS = [
  { key: 'hermes', nameKey: 'terminal.hermes' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（含 vLLM/Ollama 本地模型）' },
  { key: 'claude-code', nameKey: 'terminal.claude' as const, urlType: 'anthropic', excludeLocal: true, hint: '支持：Anthropic 兼容供应商（不支持本地模型）' },
  { key: 'codex', nameKey: 'terminal.codex' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（含 vLLM/Ollama 本地模型）' },
  { key: 'kimi-cli', nameKey: 'terminal.kimi' as const, urlType: 'openai', internalOnly: true, hint: '支持：仅 Kimi Code 官方（OAuth 登录）' },
  { key: 'gemini-cli', nameKey: 'terminal.gemini' as const, urlType: 'any', hint: '支持：任意供应商（自动格式转换）' },
  { key: 'qwen-code', nameKey: 'terminal.qwen' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（含 vLLM/Ollama 本地模型）' },
  { key: 'codebuddy', nameKey: 'terminal.codebuddy' as const, urlType: 'openai', internalOnly: true, hint: '支持：仅 CodeBuddy 官方（内部登录）' },
  { key: 'opencode', nameKey: 'terminal.opencode' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（含 vLLM/Ollama 本地模型）' },
  { key: 'aoe-code', nameKey: 'terminal.aoe' as const, urlType: 'any', hint: '支持：Anthropic / OpenAI 兼容（含本地模型）' },
  { key: 'cline', nameKey: 'terminal.cline' as const, urlType: 'any', internalOnly: true, hint: '支持：Anthropic / OpenAI 兼容（内部配置 API Key）' },
  { key: 'mimo-code', nameKey: 'terminal.mimo' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（含 vLLM/Ollama 本地模型）' },
  { key: 'ark-cli', nameKey: 'terminal.ark' as const, urlType: 'openai', hint: '支持：OpenAI 兼容（火山方舟平台）' }
]

const INTERNAL_TOOLS = TOOLS.filter((t) => (t as any).internalOnly)
const EXTERNAL_TOOLS = TOOLS.filter((t) => !(t as any).internalOnly)

// 本地模型预设
const LOCAL_PRESETS = [
  { key: 'vllm', name: 'vLLM', ip: '127.0.0.1', port: '8000', desc: 'vLLM OpenAI 兼容服务' },
  { key: 'ollama', name: 'Ollama', ip: '127.0.0.1', port: '11434', desc: 'Ollama 本地模型服务' },
  { key: 'lmstudio', name: 'LM Studio', ip: '127.0.0.1', port: '1234', desc: 'LM Studio 本地服务' },
  { key: 'custom', name: '自定义', ip: '127.0.0.1', port: '8000', desc: '自定义地址和端口' }
]

// 检查后端是否兼容工具
const isBackendCompatible = (backend: any, tool: { urlType: string; providerKeys?: string[]; excludeLocal?: boolean }): boolean => {
  // 自定义和本地供应商默认兼容所有工具
  const provider = backend.provider || 'custom'
  if (provider === 'custom' || provider === 'local') {
    // 如果工具排除本地模型，则不兼容
    if (tool.excludeLocal) return false
    return true
  }

  // 工具有供应商限制时，检查供应商是否在允许列表中
  if (tool.providerKeys && !tool.providerKeys.includes(provider)) return false

  // 检查 URL 类型兼容性
  if (tool.urlType === 'any') return true
  if (tool.urlType === 'openai') return !!backend.openaiBaseUrl
  if (tool.urlType === 'anthropic') return !!backend.anthropicBaseUrl
  return true
}

const ConfigPanel = () => {
  const { backends, addBackend, updateBackend, deleteBackend, setActiveBackend, toolBackendMap, setToolBackend, enabledTools } = useAppStore()
  const { t } = useI18n()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState<BackendFormData>(defaultFormData)
  const [showApiKey, setShowApiKey] = useState(false)
  const [isLocal, setIsLocal] = useState(false)
  const [localIp, setLocalIp] = useState('127.0.0.1')
  const [localPort, setLocalPort] = useState('8000')
  const [modelList, setModelList] = useState<string[]>([])
  const [fetchingModels, setFetchingModels] = useState(false)
  // Track pending (not yet activated) tool selections
  const [pendingToolMap, setPendingToolMap] = useState<Record<string, string>>({})

  const resetForm = () => {
    setFormData(defaultFormData)
    setEditingId(null)
    setIsLocal(false)
    setLocalIp('127.0.0.1')
    setLocalPort('8000')
    setModelList([])
    setShowApiKey(false)
  }

  const openAddForm = () => {
    resetForm()
    setShowForm(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const dataToSave = { ...formData }

    // 本地模式不保存供应商
    if (isLocal) {
      dataToSave.openaiBaseUrl = `http://${localIp}:${localPort}/v1`
      dataToSave.provider = 'local'
    }

    if (editingId) {
      const updated = await window.electronAPI.backend.update(editingId, {
        ...dataToSave,
        updatedAt: Date.now()
      })
      if (updated) {
        updateBackend(editingId, { ...dataToSave, updatedAt: Date.now() })
      }
    } else {
      const newBackend = await window.electronAPI.backend.add({
        ...dataToSave,
        isActive: false
      })
      if (newBackend) {
        addBackend(newBackend)
      }
    }

    resetForm()
    setShowForm(false)
  }

  const handleProviderChange = (providerKey: string) => {
    const provider = PROVIDERS.find((p) => p.key === providerKey)
    if (provider && providerKey !== 'custom') {
      setFormData((prev) => ({
        ...prev,
        provider: providerKey,
        openaiBaseUrl: provider.openaiUrl,
        anthropicBaseUrl: provider.anthropicUrl
      }))
    } else {
      setFormData((prev) => ({ ...prev, provider: providerKey }))
    }
  }

  const handleEdit = (id: string) => {
    const backend = backends.find((b) => b.id === id)
    if (backend) {
      setFormData({
        name: backend.name,
        provider: backend.provider || 'custom',
        openaiBaseUrl: backend.openaiBaseUrl,
        anthropicBaseUrl: backend.anthropicBaseUrl,
        apiKey: backend.apiKey,
        defaultModel: backend.defaultModel,
        contextWindow: backend.contextWindow || 1000000
      })
      // Detect if it's a local URL (http://ip:port pattern)
      const localMatch = backend.openaiBaseUrl.match(/^http:\/\/([^:]+):(\d+)\/v1$/)
      if (localMatch) {
        setIsLocal(true)
        setLocalIp(localMatch[1])
        setLocalPort(localMatch[2])
      } else {
        setIsLocal(false)
      }
      setEditingId(id)
      setModelList([])
      setShowForm(true)
    }
  }

  const handleDelete = async (id: string) => {
    if (confirm(t('config.messages.deleteConfirm'))) {
      const success = await window.electronAPI.backend.delete(id)
      if (success) {
        deleteBackend(id)
      }
    }
  }

  const handleTestConnection = async (backendId: string) => {
    try {
      const result = await window.electronAPI.backend.testConnection(backendId)
      if (result.success) {
        showAlert(t('config.messages.testSuccess'))
      } else {
        let msg = t('config.messages.testFailed') + '\n\n' + result.error
        if (result.detail) {
          msg += '\n\n' + result.detail
        }
        showAlert(msg)
      }
    } catch {
      showAlert(t('config.messages.testFailed'))
    }
  }

  const handleFetchModels = async () => {
    const baseUrl = isLocal
      ? `http://${localIp}:${localPort}/v1`
      : formData.openaiBaseUrl

    if (!baseUrl) return

    setFetchingModels(true)
    setModelList([])
    try {
      const url = baseUrl.replace(/\/+$/, '') + '/models'
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (formData.apiKey) {
        headers['Authorization'] = `Bearer ${formData.apiKey}`
      }
      const resp = await fetch(url, { headers })
      if (!resp.ok) {
        showAlert(`${t('config.messages.testFailed')}: HTTP ${resp.status}`)
        return
      }
      const data = await resp.json()
      const models: string[] = (data.data || []).map((m: any) => m.id)
      if (models.length === 0) {
        showAlert(t('config.messages.testFailed') + ': No models returned')
        return
      }
      setModelList(models)
      // Auto-select first model if no model is currently set
      if (!formData.defaultModel && models.length > 0) {
        setFormData((prev) => ({ ...prev, defaultModel: models[0] }))
      }
    } catch (err) {
      showAlert(t('config.messages.testFailed') + ': ' + (err as Error).message)
    } finally {
      setFetchingModels(false)
    }
  }

  // Activate a single tool's currently selected backend (or clear if empty)
  const handleActivateTool = async (toolName: string) => {
    const backendId = getToolSelectValue(toolName)
    if (backendId === undefined) return
    if (backendId) {
      const backend = backends.find((b) => b.id === backendId)
      if (!backend) {
        showAlert(t('config.messages.backendNotFound'))
        return
      }
      if (!backend.defaultModel) {
        showAlert(`后端 "${backend.name}" 未设置默认模型，请先编辑后端并填写模型名称。`)
        return
      }
    }
    const id = backendId || null
    const success = await window.electronAPI.backend.setToolActive(toolName, id)
    if (success) {
      setToolBackend(toolName, id)
      // Remove from pending
      setPendingToolMap((prev) => {
        const next = { ...prev }
        delete next[toolName]
        return next
      })
    }
  }

  // Activate a backend for all enabled tools
  const handleGlobalActivate = async (backendId: string) => {
    const backend = backends.find((b) => b.id === backendId)
    if (!backend) {
      showAlert(t('config.messages.backendNotFound'))
      return
    }
    if (!backend.defaultModel) {
      showAlert(`后端 "${backend.name}" 未设置默认模型，请先编辑后端并填写模型名称。`)
      return
    }
    const success = await window.electronAPI.backend.setActive(backendId)
    if (success) {
      setActiveBackend(backendId)
      // Update store's toolBackendMap for enabled tools only
      for (const tool of TOOLS) {
        if (enabledTools.includes(tool.key)) {
          setToolBackend(tool.key, backendId)
        }
      }
      setPendingToolMap({})
    }
  }

  // Reset a tool's backend assignment to unassigned
  const handleResetTool = async (toolName: string) => {
    const success = await window.electronAPI.backend.setToolActive(toolName, null)
    if (success) {
      setToolBackend(toolName, null)
      setPendingToolMap((prev) => {
        const next = { ...prev }
        delete next[toolName]
        return next
      })
    }
  }

  const getToolsForBackend = (backendId: string): string[] => {
    const tools: string[] = []
    for (const [tool, id] of Object.entries(toolBackendMap)) {
      if (id === backendId) {
        const toolInfo = TOOLS.find((t) => t.key === tool)
        if (toolInfo) {
          tools.push(t(toolInfo.nameKey))
        }
      }
    }
    return tools
  }

  // Get display value: pending takes precedence over committed
  const getToolSelectValue = (toolKey: string): string => {
    if (toolKey in pendingToolMap) return pendingToolMap[toolKey]
    return toolBackendMap[toolKey] || ''
  }

  const isLocalBackend = (url: string): boolean => {
    return /^https?:\/\/(\d{1,3}\.){3}\d{1,3}:\d+\/v\d/.test(url)
  }

  const formatContextWindow = (tokens: number): string => {
    if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(tokens % 1000000 === 0 ? 0 : 1)}M`
    if (tokens >= 1000) return `${(tokens / 1000).toFixed(tokens % 1000 === 0 ? 0 : 1)}K`
    return tokens.toString()
  }

  return (
    <div className="config-panel">
      <div className="config-header">
        <h2>{t('config.title')}</h2>
        <button className="add-btn" onClick={openAddForm}>
          + {t('config.addBackend')}
        </button>
      </div>

      {/* AI Tool Backend Assignment */}
      <div className="tool-assignment-section">
        {/* Hermes - standalone row at top */}
        {enabledTools.includes('hermes') && (() => {
          const tool = TOOLS.find((t) => t.key === 'hermes')!
          const selectedBackend = getToolSelectValue('hermes')
          const savedBackend = toolBackendMap['hermes']
          const isAlreadyActive = !!savedBackend && savedBackend === selectedBackend
          return (
            <div className="tool-assignment-hermes">
              <div className="tool-assignment-row">
                <span className="tool-assignment-name"><img src={HERMES_AVATAR} alt="Hermes" style={{ width: 16, height: 16, borderRadius: 3, verticalAlign: 'middle', marginRight: 6 }} />{t(tool.nameKey)}</span>
                <select
                  className={`tool-assignment-select ${isAlreadyActive ? 'active' : ''}`}
                  value={selectedBackend}
                  onChange={(e) =>
                    setPendingToolMap((prev) => ({ ...prev, hermes: e.target.value }))
                  }
                >
                  <option value="" disabled hidden>{t('config.noBackend')}</option>
                  {backends.map((b) => (
                    <option key={b.id} value={b.id} disabled={!isBackendCompatible(b, tool)}>
                      {b.name}{b.id === savedBackend ? `(${t('config.activated')})` : ''}{!isBackendCompatible(b, tool) ? ' ✗' : ''}
                    </option>
                  ))}
                </select>
                {(() => {
                  const showReset = !!savedBackend && (savedBackend === selectedBackend || selectedBackend === '')
                  return (
                    <button
                      className={showReset ? 'tool-reset-btn' : 'tool-activate-btn'}
                      disabled={!showReset && !selectedBackend}
                      onClick={() => showReset ? handleResetTool('hermes') : handleActivateTool('hermes')}
                    >
                      {showReset ? t('config.reset') : t('config.activate')}
                    </button>
                  )
                })()}
              </div>
              <span className="tool-assignment-hint">{tool.hint}</span>
            </div>
          )
        })()}

        {/* External AI tools — can use BaxCode unified config */}
        <div className="tool-assignment-grid">
          {EXTERNAL_TOOLS.filter((t) => t.key !== 'hermes' && enabledTools.includes(t.key)).map((tool) => {
            const selectedBackend = getToolSelectValue(tool.key)
            const savedBackend = toolBackendMap[tool.key]
            const isAlreadyActive = !!savedBackend && savedBackend === selectedBackend
            return (
              <div key={tool.key} className="tool-assignment-item">
                <div className="tool-assignment-row">
                  <span className="tool-assignment-name">{t(tool.nameKey)}</span>
                  <select
                    className={`tool-assignment-select ${isAlreadyActive ? 'active' : ''}`}
                    value={selectedBackend}
                    onChange={(e) =>
                      setPendingToolMap((prev) => ({ ...prev, [tool.key]: e.target.value }))
                    }
                  >
                    <option value="" disabled hidden>{t('config.noBackend')}</option>
                    {backends.map((b) => (
                      <option key={b.id} value={b.id} disabled={!isBackendCompatible(b, tool)}>
                        {b.name}{b.id === savedBackend ? `(${t('config.activated')})` : ''}{!isBackendCompatible(b, tool) ? ' ✗' : ''}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const showReset = !!savedBackend && (savedBackend === selectedBackend || selectedBackend === '')
                    return (
                      <button
                        className={showReset ? 'tool-reset-btn' : 'tool-activate-btn'}
                        disabled={!showReset && !selectedBackend}
                        onClick={() => showReset ? handleResetTool(tool.key) : handleActivateTool(tool.key)}
                      >
                        {showReset ? t('config.reset') : t('config.activate')}
                      </button>
                    )
                  })()}
                </div>
                <span className="tool-assignment-hint">{tool.hint}</span>
              </div>
            )
          })}
        </div>

        {/* Internal tools — login/API key managed inside the tool */}
        {INTERNAL_TOOLS.filter((t) => enabledTools.includes(t.key)).length > 0 && (
          <div className="tool-assignment-section-internal">
            <div className="tool-internal-header">
              <span className="tool-internal-icon">🔐</span>
              <span className="tool-internal-title">{t('config.internalTools') || '内部登录工具'}</span>
              <span className="tool-internal-desc">{t('config.internalToolsHint') || '以下工具只能在内部操作登录或配置 API Key'}</span>
            </div>
            <div className="tool-assignment-grid">
              {INTERNAL_TOOLS.filter((t) => enabledTools.includes(t.key)).map((tool) => {
                return (
                  <div key={tool.key} className="tool-assignment-item internal">
                    <div className="tool-assignment-row">
                      <span className="tool-assignment-name">{t(tool.nameKey)}</span>
                    </div>
                    <span className="tool-assignment-hint">{tool.hint}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>

      <div className="backend-list">
        {backends.map((backend) => {
          const usedByTools = getToolsForBackend(backend.id)
          const enabledAiTools = TOOLS.filter((t) => enabledTools.includes(t.key))
          const isAllActive =
            enabledAiTools.length > 0 &&
            enabledAiTools.every((t) => toolBackendMap[t.key] === backend.id)
          return (
            <div
              key={backend.id}
              className={`backend-card ${usedByTools.length > 0 ? 'active' : ''}`}
            >
              <div className="backend-info">
                <div className="backend-header">
                  <h3>{backend.name}</h3>
                  {backend.provider && backend.provider !== 'custom' && (
                    <span className="backend-provider-badge">
                      {PROVIDERS.find((p) => p.key === backend.provider)?.name || backend.provider}
                    </span>
                  )}
                  <span className={`backend-type-badge ${isLocalBackend(backend.openaiBaseUrl) ? 'local' : 'provider'}`}>
                    {isLocalBackend(backend.openaiBaseUrl) ? t('config.localBadge') : t('config.providerBadge')}
                  </span>
                  {usedByTools.length > 0 && (
                    <div className="backend-tool-badges">
                      {usedByTools.map((toolName) => (
                        <span key={toolName} className="backend-tool-badge">
                          {toolName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <p className="backend-url">{t('config.openaiUrl')}: {backend.openaiBaseUrl || '-'}</p>
                <p className="backend-url">{t('config.anthropicUrl')}: {backend.anthropicBaseUrl || '-'}</p>
                <p className="backend-model">{t('config.defaultModel')}: {backend.defaultModel}</p>
                <p className="backend-context">{t('config.contextWindow')}: {formatContextWindow(backend.contextWindow || 1000000)}</p>
              </div>
              <div className="backend-actions">
                <button
                  className="activate-btn"
                  disabled={isAllActive}
                  onClick={() => handleGlobalActivate(backend.id)}
                >
                  {isAllActive ? t('config.activated') : t('config.activateAll')}
                </button>
                <button
                  className="test-btn"
                  onClick={() => handleTestConnection(backend.id)}
                >
                  {t('config.test')}
                </button>
                <button
                  className="edit-btn"
                  onClick={() => handleEdit(backend.id)}
                >
                  {t('common.edit')}
                </button>
                <button
                  className="delete-btn"
                  onClick={() => handleDelete(backend.id)}
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {showForm && (
        <div className="config-form-overlay">
          <div className="config-form">
            <h3>{editingId ? t('config.editBackend') : t('config.addBackend')}</h3>
            <form onSubmit={handleSubmit}>
              {!editingId && (
                <div className="form-group">
                  <label>{t('config.backendType')}</label>
                  <div className="backend-type-toggle">
                    <button
                      type="button"
                      className={`type-toggle-btn ${!isLocal ? 'active' : ''}`}
                      onClick={() => setIsLocal(false)}
                    >
                      {t('config.remoteModel')}
                    </button>
                    <button
                      type="button"
                      className={`type-toggle-btn ${isLocal ? 'active' : ''}`}
                      onClick={() => setIsLocal(true)}
                    >
                      {t('config.localModel')}
                    </button>
                  </div>
                </div>
              )}
              {isLocal && !editingId && (
                <div className="form-group">
                  <label>本地模型服务</label>
                  <div className="local-preset-grid">
                    {LOCAL_PRESETS.filter((p) => p.key !== 'custom').map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        className={`local-preset-btn ${localIp === preset.ip && localPort === preset.port ? 'active' : ''}`}
                        onClick={() => {
                          setLocalIp(preset.ip)
                          setLocalPort(preset.port)
                        }}
                      >
                        <span className="local-preset-name">{preset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!isLocal && (<div className="form-group">
                <label>{t('config.provider') || '供应商'}</label>
                <select
                  value={formData.provider}
                  onChange={(e) => handleProviderChange(e.target.value)}
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.key} value={p.key}>{p.name}</option>
                  ))}
                </select>
              </div>)}
              <div className="form-group">
                <label>{t('config.name')}</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t('config.namePlaceholder')}
                  required
                />
              </div>
              {isLocal ? (
                <div className="form-group">
                  <label>{t('config.localIp')} + {t('config.localPort')}</label>
                  <div className="local-address-row">
                    <input
                      type="text"
                      className="local-ip-input"
                      value={localIp}
                      onChange={(e) => setLocalIp(e.target.value)}
                      placeholder="192.168.1.100"
                      required
                    />
                    <span className="local-colon">:</span>
                    <input
                      type="text"
                      className="local-port-input"
                      value={localPort}
                      onChange={(e) => setLocalPort(e.target.value)}
                      placeholder="8000"
                      required
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="form-group">
                    <label>{t('config.openaiUrl')}</label>
                    <input
                      type="text"
                      value={formData.openaiBaseUrl}
                      onChange={(e) => setFormData({ ...formData, openaiBaseUrl: e.target.value })}
                      placeholder="https://api.example.com/v1"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>{t('config.anthropicUrl')}</label>
                    <input
                      type="text"
                      value={formData.anthropicBaseUrl}
                      onChange={(e) => setFormData({ ...formData, anthropicBaseUrl: e.target.value })}
                      placeholder="https://api.example.com/v1"
                    />
                  </div>
                </>
              )}
              <div className="form-group">
                <label>{t('config.apiKey')}</label>
                <div className="password-input-wrapper">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={formData.apiKey}
                    onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    title={showApiKey ? '隐藏' : '显示'}
                  >
                    {showApiKey ? '🙈' : '👁'}
                  </button>
                </div>
                {formData.provider && formData.provider !== 'custom' && (() => {
                  const provider = PROVIDERS.find((p) => p.key === formData.provider)
                  return provider?.website ? (
                    <button
                      type="button"
                      className="provider-website-link"
                      onClick={() => window.electronAPI.shell.openExternal(provider.website)}
                    >
                      {provider.websiteLabel || provider.website}
                    </button>
                  ) : null
                })()}
              </div>
              <div className="form-group">
                <label>{t('config.defaultModel')}</label>
                {modelList.length > 0 ? (
                  <select
                    value={formData.defaultModel}
                    onChange={(e) => setFormData({ ...formData, defaultModel: e.target.value })}
                    required
                  >
                    {modelList.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={formData.defaultModel}
                    onChange={(e) => setFormData({ ...formData, defaultModel: e.target.value })}
                    placeholder="gpt-4, qwen-max, etc."
                    required
                  />
                )}
              </div>
              <div className="form-group">
                <label>{t('config.contextWindow') || '上下文长度 (tokens)'}</label>
                <input
                  type="number"
                  value={formData.contextWindow}
                  onChange={(e) => setFormData({ ...formData, contextWindow: parseInt(e.target.value) || 1000000 })}
                  placeholder="32768"
                  min="1024"
                  max="1000000"
                />
              </div>
              {isLocal && (
                <div className="form-group">
                  <button
                    type="button"
                    className="fetch-models-btn"
                    onClick={handleFetchModels}
                    disabled={fetchingModels}
                  >
                    {fetchingModels ? '⏳ ' : '🔄 '}{t('config.fetchModels')}
                  </button>
                </div>
              )}
              <div className="form-actions">
                <button type="submit" className="save-btn">
                  {editingId ? t('common.save') : t('common.add')}
                </button>
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => {
                    resetForm()
                    setShowForm(false)
                  }}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}

export default ConfigPanel
