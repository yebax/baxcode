import { ipcMain, BrowserWindow } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, unlinkSync } from 'fs'
import { roleService } from './role'
import { skillService } from './skill'
import { terminalService } from './terminal'
import { projectService } from './project'

export interface TeamMember {
  roleId: string
  roleName: string
  icon: string
  skills: string[]
  terminalId?: string
  agentMdPath?: string
  status: 'pending' | 'active' | 'idle' | 'error'
}

export interface AgentTeamConfig {
  id: string
  projectId: string
  name: string
  description: string
  mode: 'multi-terminal' | 'claude-agents'
  toolType: string
  members: TeamMember[]
  status: 'configuring' | 'starting' | 'running' | 'stopped'
  createdAt: number
  updatedAt: number
}


class TeamService {
  private teams: Map<string, AgentTeamConfig> = new Map()

  createTeam(config: Omit<AgentTeamConfig, 'createdAt' | 'updatedAt' | 'status'>): AgentTeamConfig {
    const team: AgentTeamConfig = {
      ...config,
      status: 'configuring',
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
    this.teams.set(team.id, team)

    // Persist to disk
    const project = projectService.getById(team.projectId)
    if (project) this.saveTeam(project.codeDir, team)

    return team
  }

  getTeam(teamId: string): AgentTeamConfig | null {
    return this.teams.get(teamId) || null
  }

  getTeamsByProject(projectId: string): AgentTeamConfig[] {
    return Array.from(this.teams.values()).filter((t) => t.projectId === projectId)
  }

  getAllTeams(): AgentTeamConfig[] {
    return Array.from(this.teams.values())
  }

  // --- Persistence ---

  private getTeamDir(projectDir: string): string {
    return join(projectDir, '.baxcode', 'team')
  }

  private saveTeam(projectDir: string, team: AgentTeamConfig): void {
    const teamDir = this.getTeamDir(projectDir)
    if (!existsSync(teamDir)) mkdirSync(teamDir, { recursive: true })

    writeFileSync(join(teamDir, `${team.id}.json`), JSON.stringify(team, null, 2))
    writeFileSync(join(teamDir, `${team.id}.md`), this.generateTeamMd(team))
  }

  private deleteTeamFiles(projectDir: string, teamId: string): void {
    const teamDir = this.getTeamDir(projectDir)
    const jsonPath = join(teamDir, `${teamId}.json`)
    const mdPath = join(teamDir, `${teamId}.md`)
    try { if (existsSync(jsonPath)) unlinkSync(jsonPath) } catch {}
    try { if (existsSync(mdPath)) unlinkSync(mdPath) } catch {}
  }

  loadTeamsFromDisk(): void {
    const projects = projectService.getAll()
    for (const project of projects) {
      const teamDir = this.getTeamDir(project.codeDir)
      if (!existsSync(teamDir)) continue
      const files = readdirSync(teamDir).filter(f => f.endsWith('.json'))
      for (const file of files) {
        try {
          const data = JSON.parse(readFileSync(join(teamDir, file), 'utf-8'))
          // Reset runtime state
          data.status = 'stopped'
          data.members.forEach((m: TeamMember) => { m.terminalId = undefined; m.status = 'pending' })
          this.teams.set(data.id, data)
        } catch { /* skip corrupt files */ }
      }
    }
  }

  private generateTeamMd(team: AgentTeamConfig): string {
    const statusMap: Record<string, string> = { configuring: '配置中', starting: '启动中', running: '运行中', stopped: '已停止' }
    const modeMap: Record<string, string> = { 'multi-terminal': '多终端协作', 'claude-agents': 'Claude Agent Team' }
    const date = new Date(team.createdAt).toLocaleDateString('zh-CN')

    let md = `# 团队：${team.name}\n\n`
    md += `- 模式：${modeMap[team.mode] || team.mode}\n`
    md += `- 工具：${team.toolType}\n`
    md += `- 状态：${statusMap[team.status] || team.status}\n`
    md += `- 创建时间：${date}\n\n`
    md += `## 成员\n`
    for (const m of team.members) {
      md += `- ${m.icon} ${m.roleName} (${m.status})\n`
    }
    md += `\n## 任务描述\n${team.description}\n`
    return md
  }

  private getProjectDir(teamId: string): string | null {
    const team = this.teams.get(teamId)
    if (!team) return null
    const project = projectService.getById(team.projectId)
    return project?.codeDir || null
  }

  private notifyTerminalCreated(terminalId: string, toolType: string, projectId: string): void {
    const windows = BrowserWindow.getAllWindows()
    if (windows.length > 0) {
      windows[0].webContents.send('team:terminal-created', { terminalId, toolType, projectId })
    }
  }

  async launchTeam(teamId: string): Promise<boolean> {
    const team = this.teams.get(teamId)
    if (!team) return false

    team.status = 'starting'
    team.updatedAt = Date.now()

    const project = projectService.getById(team.projectId)
    if (!project) {
      team.status = 'configuring'
      return false
    }

    try {
      let success: boolean
      if (team.mode === 'claude-agents') {
        success = await this.launchClaudeAgentTeam(team, project.codeDir)
      } else {
        success = await this.launchMultiTerminalTeam(team, project.codeDir)
      }
      if (success) this.saveTeam(project.codeDir, team)
      return success
    } catch (error) {
      console.error('Failed to launch team:', error)
      team.status = 'configuring'
      return false
    }
  }

  async stopTeam(teamId: string): Promise<boolean> {
    const team = this.teams.get(teamId)
    if (!team) return false

    for (const member of team.members) {
      if (member.terminalId) {
        try {
          await terminalService.kill(member.terminalId)
        } catch {
          // ignore
        }
        member.terminalId = undefined
        member.status = 'pending'
      }
    }

    team.status = 'stopped'
    team.updatedAt = Date.now()

    const project = projectService.getById(team.projectId)
    if (project) this.saveTeam(project.codeDir, team)

    return true
  }

  async dissolveTeam(teamId: string): Promise<boolean> {
    const team = this.teams.get(teamId)
    const projectDir = team ? projectService.getById(team.projectId)?.codeDir : null
    await this.stopTeam(teamId)
    this.teams.delete(teamId)
    if (projectDir) this.deleteTeamFiles(projectDir, teamId)
    return true
  }

  private async launchClaudeAgentTeam(team: AgentTeamConfig, projectDir: string): Promise<boolean> {
    // 1. Copy roles to project .baxcode/roles/
    for (const member of team.members) {
      await roleService.copyRoleToProject(projectDir, member.roleId)
    }

    // 2. Generate .claude/agents/*.md files
    const agentsDir = join(projectDir, '.claude', 'agents')
    if (!existsSync(agentsDir)) {
      mkdirSync(agentsDir, { recursive: true })
    }

    for (const member of team.members) {
      const agentMd = this.generateAgentMd(member.roleId, team.description)
      const mdPath = join(agentsDir, `${member.roleId}.md`)
      writeFileSync(mdPath, agentMd, 'utf-8')
      member.agentMdPath = mdPath
    }

    // 2. Write team protocol to exchange directory
    this.writeTeamProtocol(projectDir, team)
    this.writeTeamBrief(projectDir, team)

    // 3. Deploy skills for all members
    for (const member of team.members) {
      if (member.skills.length > 0) {
        skillService.deploySkills(projectDir, member.skills, 'claude-code')
      }
    }

    // 4. Generate orchestration prompt
    const orchestrationPrompt = this.generateOrchestrationPrompt(team)

    // 5. Create a single Claude Code terminal
    const terminalId = `team-claude-${team.id}`

    await terminalService.create({
      id: terminalId,
      toolType: 'claude-code',
      projectId: team.projectId,
      cwd: projectDir,
      continueSession: true
    })

    this.notifyTerminalCreated(terminalId, 'claude-code', team.projectId)

    // 6. Inject orchestration prompt after tool launches
    setTimeout(() => {
      terminalService.write(terminalId, orchestrationPrompt)
    }, 2000)

    team.status = 'running'
    team.updatedAt = Date.now()
    return true
  }

  private async launchMultiTerminalTeam(team: AgentTeamConfig, projectDir: string): Promise<boolean> {

    // Write shared team files
    this.writeTeamProtocol(projectDir, team)
    this.writeTeamBrief(projectDir, team)

    for (const member of team.members) {
      // Copy role to project
      await roleService.copyRoleToProject(projectDir, member.roleId)

      // Generate init prompt
      const initPrompt = await roleService.generateInitPrompt(projectDir, member.roleId)

      // Deploy skills
      if (member.skills.length > 0) {
        skillService.deploySkills(projectDir, member.skills, team.toolType)
      }

      // Create terminal
      const terminalId = `team-${team.id}-${member.roleId}`
      member.terminalId = terminalId

      await terminalService.create({
        id: terminalId,
        toolType: team.toolType,
        projectId: team.projectId,
        cwd: projectDir,
        continueSession: true
      })

      this.notifyTerminalCreated(terminalId, team.toolType, team.projectId)

      // Inject role init prompt after tool launches
      const capturedId = terminalId
      const capturedPrompt = initPrompt
      setTimeout(() => {
        terminalService.write(capturedId, capturedPrompt)
      }, 1500 + team.members.indexOf(member) * 500)

      member.status = 'active'
    }

    team.status = 'running'
    team.updatedAt = Date.now()
    return true
  }

  generateAgentMd(roleId: string, teamDescription: string): string {
    const prompt = roleService.getPromptForAny(roleId)
    const profile = roleService.getProfileForAny(roleId)
    const role = roleService.getById(roleId)
    const skills = skillService.getSkillsForRole(roleId)

    const roleName = role?.name || roleId
    const description = profile ? profile.split('\n').find((l: string) => l && !l.startsWith('#'))?.trim() || '' : ''

    let md = `---\nname: ${roleName}\ndescription: ${description}\n---\n\n`
    md += prompt || ''
    md += '\n\n'

    if (skills.length > 0) {
      md += '## Available Skills\n\n'
      for (const skill of skills) {
        md += `- **${skill.name}**: ${skill.description}\n`
      }
      md += '\n'
    }

    md += `## Team Context\n\n`
    md += `You are part of a team working on: ${teamDescription}\n`
    md += `Coordinate with other team agents through files in \`.baxcode/shared/exchange/\`.\n`

    return md
  }

  generateOrchestrationPrompt(team: AgentTeamConfig): string {
    const memberList = team.members.map((m) => {
      const profile = roleService.getProfileForAny(m.roleId)
      const desc = profile ? profile.split('\n').find((l: string) => l && !l.startsWith('#'))?.trim() || '' : ''
      return `- **${m.roleName}** (${m.icon}): ${desc}`
    }).join('\n')

    const agentList = team.members.map((m) => `  - ${m.roleId}.md`).join('\n')

    return `# Agent Team: ${team.name}

## Task
${team.description}

## Team Members
${memberList}

## Available Agents
The following agent definitions are available in \`.claude/agents/\`:
${agentList}

Please use the Agent tool to spawn sub-agents from these definitions as needed for the task.
Assign appropriate subtasks to each agent based on their expertise.

## Coordination Protocol
- Read the team brief at \`.baxcode/shared/exchange/team-brief.md\` for full coordination details
- Each agent writes output to \`.baxcode/shared/exchange/{roleId}-output.md\`
- Cross-agent requests go to \`.baxcode/shared/exchange/requests/\`
- Shared artifacts go to \`.baxcode/shared/exchange/artifacts/\`

Start by analyzing the task, breaking it down into subtasks, and delegating to the appropriate agents.
`
  }

  private writeTeamProtocol(projectDir: string, team: AgentTeamConfig): void {
    const exchangeDir = join(projectDir, '.baxcode', 'shared', 'exchange')
    if (!existsSync(exchangeDir)) {
      mkdirSync(exchangeDir, { recursive: true })
    }

    const protocol = `# Agent Team Coordination Protocol

## Team: ${team.name}
- Mode: ${team.mode}
- Members: ${team.members.map((m) => m.roleName).join(', ')}

## File Conventions
- \\\`{roleId}-output.md\\\` — Agent's work output
- \\\`{roleId}-status.md\\\` — Status file (JSON frontmatter: status, progress, updatedAt)
- \\\`requests/{timestamp}-{from}-{to}.md\\\` — Cross-agent task requests
- \\\`artifacts/\\\` — Shared code or document artifacts

## Status Format
\\\`\\\`\\\`markdown
---
status: working | done | blocked
progress: 0-100
updatedAt: ISO timestamp
---
Current status description
\\\`\\\`\\\`

## How to Coordinate
1. Read \\\`team-brief.md\\\` to understand the team and task
2. Write your output to \\\`{your-roleId}-output.md\\\`
3. Update your status in \\\`{your-roleId}-status.md\\\`
4. Request help by writing to \\\`requests/{timestamp}-{your-roleId}-{target-roleId}.md\\\`
5. Check other agents' outputs by reading their \\\`{roleId}-output.md\\\`
`
    writeFileSync(join(exchangeDir, 'team-protocol.md'), protocol, 'utf-8')
  }

  private writeTeamBrief(projectDir: string, team: AgentTeamConfig): void {
    const exchangeDir = join(projectDir, '.baxcode', 'shared', 'exchange')
    if (!existsSync(exchangeDir)) {
      mkdirSync(exchangeDir, { recursive: true })
    }

    const memberDetails = team.members.map((m) => {
      const profile = roleService.getProfileForAny(m.roleId)
      return `### ${m.icon} ${m.roleName}
- Role ID: ${m.roleId}
- Skills: ${m.skills.length > 0 ? m.skills.join(', ') : 'none'}
${profile ? '- ' + profile.split('\n').filter((l: string) => l && !l.startsWith('#')).join('\n- ') : ''}`
    }).join('\n\n')

    const brief = `# Team Brief: ${team.name}

## Objective
${team.description}

## Team Members
${memberDetails}

## Coordination
See \\\`team-protocol.md\\\` for the full coordination protocol.
`
    writeFileSync(join(exchangeDir, 'team-brief.md'), brief, 'utf-8')
  }
}

export const teamService = new TeamService()

export function registerTeamIPC(): void {
  ipcMain.handle('team:create', (_, config) => {
    return teamService.createTeam(config)
  })

  ipcMain.handle('team:launch', (_, teamId) => {
    return teamService.launchTeam(teamId)
  })

  ipcMain.handle('team:stop', (_, teamId) => {
    return teamService.stopTeam(teamId)
  })

  ipcMain.handle('team:dissolve', (_, teamId) => {
    return teamService.dissolveTeam(teamId)
  })

  ipcMain.handle('team:getByProject', (_, projectId) => {
    return teamService.getTeamsByProject(projectId)
  })

  ipcMain.handle('team:getAll', () => {
    return teamService.getAllTeams()
  })
}
