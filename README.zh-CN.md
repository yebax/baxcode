<p align="center">
  <b>中文</b> | <a href="README.md">English</a>
</p>

<p align="center">
  <img src="icon/512x512.png" alt="BaxCode Logo" width="128" height="128">
</p>

<h1 align="center">BaxCode</h1>

<p align="center">
  <strong>让 AI 工具协同工作</strong><br>
  <em>Let AI Tools Work Together</em>
</p>

<p align="center">
  <a href="https://github.com/yebax/BaxCode/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" alt="License">
  </a>
  <a href="https://github.com/yebax/BaxCode/releases">
    <img src="https://img.shields.io/github/v/release/yebax/BaxCode" alt="Release">
  </a>
  <a href="https://github.com/yebax/BaxCode/issues">
    <img src="https://img.shields.io/github/issues/yebax/BaxCode" alt="Issues">
  </a>
  <a href="https://github.com/yebax/BaxCode/stargazers">
    <img src="https://img.shields.io/github/stars/yebax/BaxCode" alt="Stars">
  </a>
  <a href="https://github.com/yebax/BaxCode/network/members">
    <img src="https://img.shields.io/github/forks/yebax/BaxCode" alt="Forks">
  </a>
</p>

<p align="center">
  <a href="#功能特性">功能特性</a> •
  <a href="#支持的-ai-编程工具">支持工具</a> •
  <a href="#快速开始">快速开始</a> •
  <a href="#授权协议">授权协议</a> •
  <a href="#关于作者">关于作者</a>
</p>

---

## 什么是 BaxCode？

**BaxCode** 是一个 **AI 编程工具兼容融合平台**，它不是另一个 AI 编程工具，而是让你在一个地方统一管理和使用所有主流 AI 编程工具的桌面应用。

### 核心理念

> **让 AI 工具协同工作**
>
> BaxCode 做的是"桥梁"和"翻译器"的工作——让 Claude Code、Codex CLI、Gemini CLI、Qwen Code、Kimi Code 等不同的 AI 编程工具，都能通过统一的配置层，连接到各种大模型供应商（DeepSeek、MIMO、阿里云、字节跳动、硅基流动等）。

### 解决的痛点

| 痛点 | BaxCode 的方案 |
|------|----------------|
| 每个 AI 工具都要单独配置 API | 统一配置层，一次配置，所有工具共享 |
| 不同工具使用不同的 API 格式 | 内嵌代理自动转换 OpenAI/Anthropic/Gemini/Responses 格式 |
| 本地模型无法直接被某些工具使用 | 自动适配本地 vLLM/Ollama 到各种工具格式 |
| 切换模型供应商需要修改多个配置 | 一键切换后端，所有工具自动更新 |
| 每个工具都要开一个终端窗口 | 统一终端面板，多标签管理 |

---

## 功能特性

- **统一配置层**：集中管理所有 AI 工具的 API 配置
- **多后端支持**：一键切换 DeepSeek、MIMO、阿里云、字节跳动、硅基流动、vLLM 等
- **CLI 工具聚合**：一键启动 Claude Code、Codex CLI、Gemini CLI、Qwen Code、Kimi Code、Hermes、CodeBuddy、OpenCode
- **内嵌代理**：自动进行 OpenAI/Anthropic/Gemini/Responses API 格式转换
- **本地模型适配**：通过 vLLM/Ollama 本地部署大模型，直接用于 AI 编程工具
- **角色系统**：预置专家角色（Java、Vue、Python、后端架构师、产品经理）
- **项目管理**：项目绑定本地代码目录，支持多工具协作
- **终端管理**：多标签终端，基于 xterm.js + node-pty
- **配置隔离**：开发/生产环境配置完全隔离

---

## 支持的 AI 编程工具

| 工具 | 协议格式 | 本地模型 | 说明 |
|------|----------|----------|------|
| **Claude Code** | Anthropic Messages | ❌ | Anthropic 官方 CLI，需 Anthropic 兼容供应商 |
| **Codex CLI** | Responses API | ✅ | OpenAI 官方 CLI，支持 Responses API 格式 |
| **Gemini CLI** | Gemini API | ✅ | Google 官方 CLI，支持 Gemini API 格式 |
| **Qwen Code** | OpenAI Compatible | ✅ | 通义千问 CLI，兼容 OpenAI 格式 |
| **Kimi Code** | OpenAI Compatible | ✅ | Moonshot AI CLI，兼容 OpenAI 格式 |
| **OpenCode** | Responses API | ✅ | 开源 AI 编程助手，支持 Responses API 格式 |
| **CodeBuddy** | OpenAI Compatible | ✅ | 腾讯云 AI 编程助手，支持第三方模型 |
| **Hermes Agent** | OpenAI Compatible | ✅ | 开源 AI Agent，兼容 OpenAI 格式 |

## 支持的大模型供应商

| 供应商 | 类型 | 示例模型 |
|--------|------|----------|
| **DeepSeek** | 云端 | DeepSeek-V3, DeepSeek-R1 |
| **MIMO (小米)** | 云端 | mimo-v2.5-pro |
| **阿里云 (DashScope)** | 云端 | Qwen3-235B-A22B |
| **字节跳动 (火山引擎)** | 云端 | Doubao-pro |
| **硅基流动 (SiliconFlow)** | 云端 | Qwen3-30B-A3B |
| **vLLM** | 本地 | 任意开源模型 |
| **Ollama** | 本地 | 任意开源模型 |

---

## 快速开始

### 环境要求

- Node.js 18+ LTS
- pnpm 8+（推荐）或 npm

### 安装

```bash
# 克隆仓库
git clone https://github.com/yebax/BaxCode.git
cd BaxCode

# 安装依赖（推荐 pnpm）
pnpm install

# 安装 CLI 工具
cd cli-tools
install.bat      # Windows
# 或
./install.sh     # Linux/macOS
cd ..
```

### 开发

```bash
pnpm dev
```

### 构建

```bash
# Windows
pnpm build:win

# Linux
pnpm build:linux
```

### 首次使用

1. 启动 BaxCode
2. 进入 **大模型配置** 页面
3. 添加你的 API 供应商（如 DeepSeek、MIMO 等）
4. 选择要使用的 AI 工具（如 Claude Code、Codex CLI 等）
5. 点击工具按钮，开始 AI 编程！

---

## 技术栈

基于 Electron + React + TypeScript 构建桌面应用，内嵌 Express 代理实现协议转换。

---

## 贡献指南

我们欢迎所有形式的贡献：

1. **代码贡献** — Fork → Branch → PR
2. **策略模板** — 分享你的安全策略配置
3. **模型适配器** — 为新模型编写适配器
4. **Bug 报告** — 提交 Issue，附上复现步骤
5. **文档改进** — 修正错误或补充内容

**贡献者须知**：

- 代码风格遵循项目 ESLint 配置
- 所有 PR 需通过 CI 检查
- 安全相关修改需额外 Code Review
- 提交信息使用 Conventional Commits 格式

## 安全

如果你发现安全漏洞，请**不要**在公开 Issue 中报告。发送邮件至 yebax@foxmail.com，我们会在 48 小时内响应。

BaxCode 的安全设计遵循以下原则：

- **Fail-Closed**：假设防御已被突破，在运行时做确定性控制
- **最小权限**：Agent 只拥有完成任务所需的最小权限
- **默认拒绝**：所有未明确允许的操作默认拒绝
- **可审计**：所有 Agent 行为留痕，可追溯

## 授权协议

BaxCode 使用 [Apache License 2.0](LICENSE) 开源。

这意味着你可以自由地：

- ✅ 商业使用
- ✅ 修改和分发
- ✅ 私有化部署
- ✅ 基于 BaxCode 构建闭源商业应用

唯一的义务是保留版权声明和许可证副本。

---

## 关于作者

**BaxMan** — 独立开发者，OPC（一人公司）信仰者

> 我相信，一个人 + AI，可以做出过去一个团队才能做的事情。
>
> BaxCode 就是这个理念的实践——用 AI 编程工具赋能每一个开发者，让编程变得更简单、更高效。

- 🐙 GitHub: [@yebax](https://github.com/yebax)
- 📧 Email: yebax@foxmail.com

---

## 致谢

感谢以下 AI 编程工具：

| 工具 | 说明 |
|------|------|
| [Claude Code](https://github.com/anthropics/claude-code) | Anthropic 官方 CLI |
| [Codex CLI](https://github.com/openai/codex) | OpenAI 官方 CLI |
| [Gemini CLI](https://github.com/google-gemini/gemini-cli) | Google 官方 CLI |
| [Qwen Code](https://github.com/QwenLM/qwen-code) | 通义千问 CLI |
| [Kimi Code](https://github.com/moonshot-ai/kimi-code) | Moonshot AI CLI |
| [OpenCode](https://github.com/opencode-ai/opencode) | 开源 AI 编程助手 |
| [CodeBuddy](https://github.com/nicepkg/codebuddy) | 腾讯云 AI 编程助手 |
| [Hermes Agent](https://github.com/nicepkg/hermes) | 开源 AI Agent |
| [Cline](https://github.com/cline/cline) | VS Code AI 编程助手 |
| [MIMO Code](https://github.com/XiaoMi/mimo-code) | 小米 AI CLI |

感谢以下基础框架：

- [Electron](https://www.electronjs.org/) — 跨平台桌面应用框架
- [React](https://react.dev/) — UI 渲染框架
- [xterm.js](https://xtermjs.org/) — 终端模拟器
- [Express](https://expressjs.com/) — Web 框架（用于内嵌代理）
- [Zustand](https://github.com/pmndrs/zustand) — 轻量级状态管理
- [node-pty](https://github.com/nickolasburr/node-pty) — 跨平台伪终端

---

<p align="center">
  <strong>BaxCode</strong> — 让 AI 工具协同工作<br>
  <em>Let AI Tools Work Together</em>
</p>
