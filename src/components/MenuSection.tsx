import { useState } from 'react'

interface MenuItem {
  id: string
  level: number
  parentId: string | null
  label: string
  icon: string
  children?: MenuItem[]
  command?: string
}

interface MenuSectionProps {
  collapsed: boolean
  searchQuery: string
}

const menuData: MenuItem[] = [
  {
    id: 'claude-code',
    level: 1,
    parentId: null,
    label: 'Claude Code',
    icon: '🤖',
    children: [
      {
        id: 'cc-session',
        level: 2,
        parentId: 'claude-code',
        label: 'Session Management',
        icon: '📋',
        children: [
          { id: 'cc-help', level: 3, parentId: 'cc-session', label: 'Help', icon: '❓', command: '/help' },
          { id: 'cc-clear', level: 3, parentId: 'cc-session', label: 'Clear', icon: '🗑️', command: '/clear' },
          { id: 'cc-compact', level: 3, parentId: 'cc-session', label: 'Compact', icon: '📦', command: '/compact' },
          { id: 'cc-cost', level: 3, parentId: 'cc-session', label: 'Cost', icon: '💰', command: '/cost' }
        ]
      },
      {
        id: 'cc-files',
        level: 2,
        parentId: 'claude-code',
        label: 'File Operations',
        icon: '📁',
        children: [
          { id: 'cc-load', level: 3, parentId: 'cc-files', label: 'Load File', icon: '📄', command: '/load' },
          { id: 'cc-edit', level: 3, parentId: 'cc-files', label: 'Edit', icon: '✏️', command: '/edit' },
          { id: 'cc-find', level: 3, parentId: 'cc-files', label: 'Find Symbol', icon: '🔍', command: '/find' }
        ]
      },
      {
        id: 'cc-dev',
        level: 2,
        parentId: 'claude-code',
        label: 'Development',
        icon: '🛠️',
        children: [
          { id: 'cc-debug', level: 3, parentId: 'cc-dev', label: 'Debug', icon: '🐛', command: '/debug' },
          { id: 'cc-test', level: 3, parentId: 'cc-dev', label: 'Test', icon: '🧪', command: '/test' },
          { id: 'cc-lint', level: 3, parentId: 'cc-dev', label: 'Lint', icon: '✓', command: '/lint' },
          { id: 'cc-git', level: 3, parentId: 'cc-dev', label: 'Git', icon: '📦', command: '/git' }
        ]
      }
    ]
  },
  {
    id: 'codex',
    level: 1,
    parentId: null,
    label: 'Codex CLI',
    icon: '💻',
    children: [
      {
        id: 'codex-session',
        level: 2,
        parentId: 'codex',
        label: 'Session Management',
        icon: '📋',
        children: [
          { id: 'codex-help', level: 3, parentId: 'codex-session', label: 'Help', icon: '❓', command: '/help' },
          { id: 'codex-new', level: 3, parentId: 'codex-session', label: 'New Session', icon: '🆕', command: '/new' },
          { id: 'codex-clear', level: 3, parentId: 'codex-session', label: 'Clear', icon: '🗑️', command: '/clear' },
          { id: 'codex-undo', level: 3, parentId: 'codex-session', label: 'Undo', icon: '↩️', command: '/undo' },
          { id: 'codex-compact', level: 3, parentId: 'codex-session', label: 'Compact', icon: '📦', command: '/compact' }
        ]
      },
      {
        id: 'codex-config',
        level: 2,
        parentId: 'codex',
        label: 'Configuration',
        icon: '⚙️',
        children: [
          { id: 'codex-model', level: 3, parentId: 'codex-config', label: 'Model', icon: '🧠', command: '/model' },
          { id: 'codex-approvals', level: 3, parentId: 'codex-config', label: 'Approvals', icon: '🔐', command: '/approvals' }
        ]
      },
      {
        id: 'codex-dev',
        level: 2,
        parentId: 'codex',
        label: 'Development',
        icon: '🛠️',
        children: [
          { id: 'codex-init', level: 3, parentId: 'codex-dev', label: 'Init', icon: '🚀', command: '/init' },
          { id: 'codex-review', level: 3, parentId: 'codex-dev', label: 'Review', icon: '🔍', command: '/review' },
          { id: 'codex-diff', level: 3, parentId: 'codex-dev', label: 'Diff', icon: '📊', command: '/diff' },
          { id: 'codex-status', level: 3, parentId: 'codex-dev', label: 'Status', icon: '📈', command: '/status' }
        ]
      }
    ]
  },
  {
    id: 'kimi-cli',
    level: 1,
    parentId: null,
    label: 'Kimi Code',
    icon: '🌙',
    children: [
      {
        id: 'kimi-session',
        level: 2,
        parentId: 'kimi-cli',
        label: 'Session Management',
        icon: '📋',
        children: [
          { id: 'kimi-help', level: 3, parentId: 'kimi-session', label: 'Help', icon: '❓', command: '/help' },
          { id: 'kimi-new', level: 3, parentId: 'kimi-session', label: 'New Session', icon: '🆕', command: '/new' },
          { id: 'kimi-clear', level: 3, parentId: 'kimi-session', label: 'Clear', icon: '🗑️', command: '/clear' },
          { id: 'kimi-undo', level: 3, parentId: 'kimi-session', label: 'Undo', icon: '↩️', command: '/undo' },
          { id: 'kimi-compact', level: 3, parentId: 'kimi-session', label: 'Compact', icon: '📦', command: '/compact' }
        ]
      },
      {
        id: 'kimi-config',
        level: 2,
        parentId: 'kimi-cli',
        label: 'Configuration',
        icon: '⚙️',
        children: [
          { id: 'kimi-model', level: 3, parentId: 'kimi-config', label: 'Model', icon: '🧠', command: '/model' },
          { id: 'kimi-sessions', level: 3, parentId: 'kimi-config', label: 'Sessions', icon: '📚', command: '/sessions' }
        ]
      },
      {
        id: 'kimi-dev',
        level: 2,
        parentId: 'kimi-cli',
        label: 'Development',
        icon: '🛠️',
        children: [
          { id: 'kimi-init', level: 3, parentId: 'kimi-dev', label: 'Init', icon: '🚀', command: '/init' },
          { id: 'kimi-plan', level: 3, parentId: 'kimi-dev', label: 'Plan', icon: '📝', command: '/plan' },
          { id: 'kimi-yolo', level: 3, parentId: 'kimi-dev', label: 'Yolo', icon: '⚡', command: '/yolo' },
          { id: 'kimi-export', level: 3, parentId: 'kimi-dev', label: 'Export', icon: '📤', command: '/export' }
        ]
      }
    ]
  },
  {
    id: 'gemini-cli',
    level: 1,
    parentId: null,
    label: 'Gemini CLI',
    icon: '💎',
    children: [
      {
        id: 'gemini-session',
        level: 2,
        parentId: 'gemini-cli',
        label: 'Session Management',
        icon: '📋',
        children: [
          { id: 'gemini-help', level: 3, parentId: 'gemini-session', label: 'Help', icon: '❓', command: '/help' },
          { id: 'gemini-clear', level: 3, parentId: 'gemini-session', label: 'Clear', icon: '🗑️', command: '/clear' },
          { id: 'gemini-compress', level: 3, parentId: 'gemini-session', label: 'Compress', icon: '📦', command: '/compress' },
          { id: 'gemini-stats', level: 3, parentId: 'gemini-session', label: 'Stats', icon: '📈', command: '/stats' }
        ]
      },
      {
        id: 'gemini-config',
        level: 2,
        parentId: 'gemini-cli',
        label: 'Configuration',
        icon: '⚙️',
        children: [
          { id: 'gemini-model', level: 3, parentId: 'gemini-config', label: 'Model', icon: '🧠', command: '/model' },
          { id: 'gemini-settings', level: 3, parentId: 'gemini-config', label: 'Settings', icon: '🔧', command: '/settings' },
          { id: 'gemini-tools', level: 3, parentId: 'gemini-config', label: 'Tools', icon: '🔨', command: '/tools' }
        ]
      },
      {
        id: 'gemini-dev',
        level: 2,
        parentId: 'gemini-cli',
        label: 'Development',
        icon: '🛠️',
        children: [
          { id: 'gemini-init', level: 3, parentId: 'gemini-dev', label: 'Init', icon: '🚀', command: '/init' },
          { id: 'gemini-memory-add', level: 3, parentId: 'gemini-dev', label: 'Memory Add', icon: '🧩', command: '/memory add' },
          { id: 'gemini-memory-show', level: 3, parentId: 'gemini-dev', label: 'Memory Show', icon: '📖', command: '/memory show' },
          { id: 'gemini-chat-save', level: 3, parentId: 'gemini-dev', label: 'Chat Save', icon: '💾', command: '/chat save' }
        ]
      }
    ]
  },
  {
    id: 'qwen-code',
    level: 1,
    parentId: null,
    label: 'Qwen Code',
    icon: '🧠',
    children: [
      {
        id: 'qwen-session',
        level: 2,
        parentId: 'qwen-code',
        label: 'Session Management',
        icon: '📋',
        children: [
          { id: 'qwen-help', level: 3, parentId: 'qwen-session', label: 'Help', icon: '❓', command: '/help' },
          { id: 'qwen-clear', level: 3, parentId: 'qwen-session', label: 'Clear', icon: '🗑️', command: '/clear' },
          { id: 'qwen-compress', level: 3, parentId: 'qwen-session', label: 'Compress', icon: '📦', command: '/compress' },
          { id: 'qwen-stats', level: 3, parentId: 'qwen-session', label: 'Stats', icon: '📈', command: '/stats' }
        ]
      },
      {
        id: 'qwen-config',
        level: 2,
        parentId: 'qwen-code',
        label: 'Configuration',
        icon: '⚙️',
        children: [
          { id: 'qwen-model', level: 3, parentId: 'qwen-config', label: 'Model', icon: '🧠', command: '/model' },
          { id: 'qwen-tools', level: 3, parentId: 'qwen-config', label: 'Tools', icon: '🔨', command: '/tools' }
        ]
      },
      {
        id: 'qwen-dev',
        level: 2,
        parentId: 'qwen-code',
        label: 'Development',
        icon: '🛠️',
        children: [
          { id: 'qwen-init', level: 3, parentId: 'qwen-dev', label: 'Init', icon: '🚀', command: '/init' },
          { id: 'qwen-plan', level: 3, parentId: 'qwen-dev', label: 'Plan', icon: '📝', command: '/plan' },
          { id: 'qwen-review', level: 3, parentId: 'qwen-dev', label: 'Review', icon: '🔍', command: '/review' },
          { id: 'qwen-summary', level: 3, parentId: 'qwen-dev', label: 'Summary', icon: '📄', command: '/summary' }
        ]
      }
    ]
  }
]

const MenuSection = ({ collapsed, searchQuery }: MenuSectionProps) => {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set())

  const toggleExpand = (id: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleCommand = (command: string) => {
    // TODO: Send command to terminal via IPC
    console.log('Execute command:', command)
  }

  const filterMenu = (items: MenuItem[], query: string): MenuItem[] => {
    if (!query) return items

    return items.reduce<MenuItem[]>((acc, item) => {
      const matchesQuery = item.label.toLowerCase().includes(query.toLowerCase())
      const filteredChildren = item.children ? filterMenu(item.children, query) : []

      if (matchesQuery || filteredChildren.length > 0) {
        acc.push({
          ...item,
          children: filteredChildren.length > 0 ? filteredChildren : item.children
        })
      }

      return acc
    }, [])
  }

  const renderMenuItem = (item: MenuItem, depth: number = 0) => {
    const isExpanded = expandedItems.has(item.id)
    const hasChildren = item.children && item.children.length > 0

    return (
      <div key={item.id} className="menu-item-container">
        <button
          className={`menu-item level-${item.level}`}
          style={{ paddingLeft: `${(depth * 16) + 12}px` }}
          onClick={() => {
            if (hasChildren) {
              toggleExpand(item.id)
            } else if (item.command) {
              handleCommand(item.command)
            }
          }}
        >
          <span className="menu-icon">{item.icon}</span>
          {!collapsed && (
            <>
              <span className="menu-label">{item.label}</span>
              {hasChildren && (
                <span className={`expand-icon ${isExpanded ? 'expanded' : ''}`}>
                  ▶
                </span>
              )}
            </>
          )}
        </button>
        {!collapsed && hasChildren && isExpanded && (
          <div className="menu-children">
            {item.children!.map((child) => renderMenuItem(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const filteredMenu = filterMenu(menuData, searchQuery)

  return (
    <div className="menu-section">
      {!collapsed && <h3 className="section-title">AI Tools</h3>}
      <div className="menu-list">
        {filteredMenu.map((item) => renderMenuItem(item))}
      </div>
    </div>
  )
}

export default MenuSection
