# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language

所有解释和说明使用中文输出。

## Project Overview

BaxCode 是一个 AI 编程工具兼容融合平台，通过统一配置层聚合多个 AI 编程 CLI 工具（Claude Code、Codex CLI、Gemini CLI、Kimi Code 等），支持一键切换多种后端供应商（DeepSeek、MIMO、阿里云、字节跳动、硅基流动、vLLM 等）。

**核心理念：让 AI 工具协同工作**

## 常用命令

```bash
# 开发
pnpm dev                    # 启动开发模式（自动查找可用端口）
pnpm dev:simple             # 简单启动 vite

# 构建
pnpm build:win              # Windows x64 构建
pnpm build:win-arm64        # Windows ARM64 构建
pnpm build:linux            # Linux x64 构建
pnpm build:linux-arm64      # Linux ARM64 构建

# 测试
pnpm test                   # 运行单元测试（vitest）
pnpm test:watch             # 监听模式运行测试
pnpm test:ui                # 启动测试 UI 界面
pnpm test:e2e               # 运行端到端测试（playwright）
pnpm test:e2e:ui            # 启动 E2E 测试 UI

# 代码质量
pnpm lint                   # ESLint 检查
pnpm typecheck              # TypeScript 类型检查

# CLI 工具安装
cd cli-tools && install.bat  # Windows
cd cli-tools && ./install.sh # Linux/macOS
```

## 架构

BaxCode 采用 Electron 单应用架构，分为两个核心进程：

### 主进程 (electron/main/)

- **index.ts** - 应用入口，初始化服务、注册 IPC 处理器、创建窗口
- **services/** - 核心服务模块
  - `backend.ts` - 后端配置管理，AES-256-GCM 加密 API Key
  - `terminal.ts` - 终端管理，基于 node-pty 创建伪终端
  - `proxy/` - 内嵌 Express 代理，处理 API 格式转换
    - `adapters/` - 各工具的协议适配器（codex、gemini、claude、qwen 等）
    - `registry.ts` - 适配器注册中心
    - `types.ts` - 代理类型定义
  - `project.ts` - 项目管理，绑定本地代码目录
  - `role.ts` - 角色系统，管理专家角色预设
  - `skill.ts` - 技能管理
  - `team.ts` - 团队协作管理
  - `workflow.ts` - 工作流管理
  - `hermes.ts` - Hermes Agent 集成
  - `cli-tools.ts` - CLI 工具路径解析
  - `tools-config.ts` - 工具启用/禁用配置
  - `stats.ts` - Token 使用统计
  - `logger.ts` - 日志系统

### 渲染进程 (src/)

- **App.tsx** - 主应用组件
- **components/** - UI 组件
  - `Sidebar.tsx` - 侧边栏（75KB，包含主要导航逻辑）
  - `TerminalPanel.tsx` - 终端面板（xterm.js 集成）
  - `ConfigPanel.tsx` - 后端配置界面
  - `MenuSection.tsx` - 菜单系统
  - `RoleSection.tsx` - 角色选择
  - `ProjectInfoPanel.tsx` - 项目信息
  - `TeamCreateModal.tsx` - 团队创建
  - `WorkflowPanel.tsx` - 工作流面板
  - `HermesPanel.tsx` - Hermes Agent 面板
  - `LlmWikiPanel.tsx` - 知识库面板
  - `SkillModal.tsx` - 技能管理
- **store/index.ts** - Zustand 状态管理
- **locales/** - 国际化（zh-CN、en-US）
- **types/electron.d.ts** - Electron API 类型定义

### IPC 通信

通过 `electron/preload/index.ts` 暴露安全的 API 到渲染进程：

- `backend:*` - 后端配置 CRUD、激活、连接测试
- `terminal:*` - 终端创建/销毁、命令写入、数据回调
- `project:*` - 项目创建/打开/编辑/删除
- `role:*` - 角色管理、System Prompt 注入
- `skill:*` - 技能管理
- `team:*` - 团队协作
- `workflow:*` - 工作流管理
- `hermes:*` - Hermes Agent 功能
- `llmWiki:*` - 知识库管理
- `stats:*` - 统计数据
- `userSettings:*` - 用户设置
- `cliTools:*` - CLI 工具查询
- `toolsConfig:*` - 工具配置

## 核心模块

### 1. 统一配置层

- 集中管理所有 AI 工具的 API 配置
- 支持多种后端类型，使用适配器模式
- AES-256-GCM 加密 API Key，绑定机器指纹
- 每个工具可独立绑定不同后端（toolBackendMap）
- 环境变量注入：`OPENAI_API_BASE`、`OPENAI_API_KEY`、`ANTHROPIC_BASE_URL`

### 2. 内嵌代理

- Express 服务运行在主进程，随机端口绑定（127.0.0.1）
- 协议转换：OpenAI ↔ Anthropic ↔ Gemini ↔ Responses API
- 动态路由表，后端切换时自动重载
- 适配器注册机制：`registerAdapter(new XxxAdapter())`

### 3. 终端管理

- node-pty 创建跨平台伪终端
- 多标签管理，状态：idle、running、busy、error
- xterm.js Canvas 渲染，WebGL 加速
- 应用退出时自动清理所有终端进程

### 4. CLI 工具集成

工具位于 `cli-tools/` 目录，与用户全局 npm 安装隔离：

| 工具 | 命令 | API 格式 |
|------|------|----------|
| Claude Code | `claude` | Anthropic Messages |
| Codex CLI | `codex` | Responses API |
| Gemini CLI | `gemini` | Gemini API |
| Kimi Code | `kimi-code` | OpenAI Compatible |
| Qwen Code | `qwen-code` | OpenAI Compatible |
| CodeBuddy | `codebuddy` | OpenAI Compatible |
| Hermes | `hermes` | OpenAI Compatible |
| OpenCode | `opencode` | Responses API |
| Cline | `cline` | OpenAI Compatible |
| MIMO Code | `mimo-code` | OpenAI Compatible |

工具路径解析顺序：
1. `cli-tools/<tool>/node_modules/.bin/`
2. `cli-tools/<tool>/bin/`
3. 系统 PATH

## 关键数据结构

**BackendConfig**（后端配置）：
```typescript
interface BackendConfig {
  id: string
  name: string
  provider?: string  // mimo, deepseek, kimi, openai, anthropic, custom
  openaiBaseUrl: string
  anthropicBaseUrl: string
  apiKey: string  // 加密存储
  defaultModel: string
  contextWindow?: number
  isActive: boolean
  createdAt: number
  updatedAt: number
}
```

**Project**（项目）：
```typescript
interface Project {
  id: string
  name: string
  codeDir: string
  sharedDir: string
  backendId?: string
  roles: Record<string, string>
  cleanupPolicy: '7d' | '30d' | 'permanent'
  icon?: string
  color?: string
  pinned?: boolean
  status?: 'active' | 'paused' | 'completed' | 'archived'
}
```

**TerminalSession**（终端会话）：
```typescript
interface TerminalSession {
  id: string
  toolType: 'claude-code' | 'codex' | 'kimi-cli' | 'gemini-cli' | 'qwen-code' | 'codebuddy' | 'hermes' | 'opencode' | 'aoe-code' | 'cline' | 'mimo-code' | 'ark-cli' | 'shell'
  projectId: string
  role: string
  status: 'idle' | 'running' | 'busy' | 'error'
}
```

## 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Electron | 28.x | 桌面应用容器 |
| React | 18.x | UI 渲染 |
| TypeScript | 5.3+ | 类型检查 |
| Vite | 5.x | 构建工具 |
| Zustand | 4.x | 状态管理 |
| xterm.js | 5.5+ | 终端模拟 |
| node-pty | 1.0+ | 伪终端 |
| Express | 4.18+ | 内嵌代理 |

## 国际化

支持中文（zh-CN）和英文（en-US），使用 `useI18n()` Hook：

```tsx
import { useI18n } from '../locales'
const { t, locale, setLocale } = useI18n()
```

翻译文件：`src/locales/zh-CN.json`、`src/locales/en-US.json`

## 测试

- **单元测试**：`tests/unit/` 目录，使用 vitest
- **E2E 测试**：`tests/e2e/` 目录，使用 playwright
- 测试配置：`vitest.config.ts`、`playwright.config.ts`

## 构建流程

构建命令执行以下步骤：
1. `prepare-build.js` - 准备构建环境
2. `swap-cli-tools.js` - 交换 CLI 工具配置
3. `tsc` - TypeScript 编译
4. `vite build` - Vite 构建
5. `electron-builder` - Electron 打包
6. `restore-cli-tools.js` - 恢复 CLI 工具配置

输出目录：`release/`

## 数据存储

- 开发环境：`~/.baxcode-dev/`
- 生产环境：`~/.baxcode/`
- 包含：Electron userData、AI 工具配置、日志
