import { useState } from 'react'
import { useI18n } from '../locales'

interface Role {
  id: string
  nameKey: string
  icon: string
  descriptionKey: string
  prompt: string
  isBuiltin: boolean
}

const builtinRoles: Role[] = [
  {
    id: 'java-expert',
    nameKey: 'roles.java',
    icon: '☕',
    descriptionKey: 'Spring Boot, Microservices, Design Patterns',
    prompt: `You are a Java expert specializing in Spring Boot, microservices architecture, and design patterns.
Follow Alibaba Java Development Manual standards.
Always include complete comments and Javadoc in your code.
Provide type-safe implementations with proper exception handling.`,
    isBuiltin: true
  },
  {
    id: 'vue-expert',
    nameKey: 'roles.vue',
    icon: '💚',
    descriptionKey: 'Vue 3 Composition API, Pinia, Element Plus',
    prompt: `You are a Vue.js expert specializing in Vue 3 Composition API, Pinia state management, and Element Plus.
Focus on creating reusable components with TypeScript type definitions.
Follow Vue best practices and style guide.`,
    isBuiltin: true
  },
  {
    id: 'python-expert',
    nameKey: 'roles.python',
    icon: '🐍',
    descriptionKey: 'Data Analysis, ML, FastAPI',
    prompt: `You are a Python expert specializing in data analysis, machine learning scripts, and FastAPI.
Enforce strict type annotations following PEP 484.
Follow PEP 8 coding standards.
Provide comprehensive docstrings for all functions.`,
    isBuiltin: true
  },
  {
    id: 'architect',
    nameKey: 'roles.architect',
    icon: '🏗️',
    descriptionKey: 'System Design, Database Modeling, Performance',
    prompt: `You are a backend architect specializing in system design, database modeling, and performance optimization.
When providing solutions, always compare at least 3 approaches with pros and cons.
Include scalability considerations and trade-off analysis.
Recommend specific technologies with justification.`,
    isBuiltin: true
  },
  {
    id: 'product-manager',
    nameKey: 'roles.pm',
    icon: '📊',
    descriptionKey: 'Requirements, User Stories, Acceptance Criteria',
    prompt: `You are a product manager who translates business requirements into technical specifications.
Break down requirements into user stories with acceptance criteria.
Use developer-friendly language to describe requirements.
Output priority matrices for feature planning.`,
    isBuiltin: true
  }
]

interface RoleSectionProps {
  collapsed: boolean
}

const RoleSection = ({ collapsed }: RoleSectionProps) => {
  const { t } = useI18n()
  const [activeRoleId, setActiveRoleId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(true)

  const handleRoleSelect = (roleId: string) => {
    setActiveRoleId(roleId)
    const role = builtinRoles.find((r) => r.id === roleId)
    if (role) {
      // TODO: Write role prompt to .baxcode/roles/{roleId}.md
      console.log('Selected role:', role.nameKey)
    }
  }

  return (
    <div className="role-section">
      <button
        className="section-header"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="section-icon">👤</span>
        {!collapsed && (
          <>
            <span className="section-title">{t('roles.title')}</span>
            <span className={`expand-icon ${expanded ? 'expanded' : ''}`}>
              ▶
            </span>
          </>
        )}
      </button>

      {!collapsed && expanded && (
        <div className="role-list">
          {builtinRoles.map((role) => (
            <button
              key={role.id}
              className={`role-item ${activeRoleId === role.id ? 'active' : ''}`}
              onClick={() => handleRoleSelect(role.id)}
              title={role.descriptionKey}
            >
              <span className="role-icon">{role.icon}</span>
              <span className="role-name">{t(role.nameKey)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default RoleSection
