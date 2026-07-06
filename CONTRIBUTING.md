# Contributing to BaxCode

感谢你对 BaxCode 项目的关注！我们欢迎所有形式的贡献。

## 如何贡献

### 1. 代码贡献

#### Fork & PR 流程

1. **Fork** 本仓库到你的 GitHub 账号
2. **Clone** 你的 Fork 到本地：
   ```bash
   git clone https://github.com/your-username/BaxCode.git
   cd BaxCode
   ```
3. **创建分支** 进行开发：
   ```bash
   git checkout -b feature/your-feature-name
   ```
4. **提交更改**：
   ```bash
   git add .
   git commit -m "feat: add your feature description"
   ```
5. **推送** 到你的 Fork：
   ```bash
   git push origin feature/your-feature-name
   ```
6. **创建 Pull Request** 到主仓库的 `main` 分支

#### Commit 信息规范

我们使用 [Conventional Commits](https://www.conventionalcommits.org/) 格式：

```
<type>(<scope>): <subject>

[optional body]

[optional footer]
```

**类型 (type)**：
- `feat`: 新功能
- `fix`: Bug 修复
- `docs`: 文档更新
- `style`: 代码格式调整（不影响功能）
- `refactor`: 代码重构
- `perf`: 性能优化
- `test`: 测试相关
- `chore`: 构建/工具相关

**示例**：
```
feat(terminal): add terminal session persistence
fix(proxy): resolve OpenAI format conversion issue
docs(readme): update installation instructions
```

### 2. 模型适配器

如果你想为新的 AI 模型编写适配器：

1. 在 `electron/main/services/proxy/adapters/` 目录创建新文件
2. 实现 `ToolAdapter` 接口：
   ```typescript
   import { ToolAdapter, ProxyHandler } from '../types'

   export class YourToolAdapter implements ToolAdapter {
     readonly toolName = 'your-tool'
     readonly routePrefix = '/tool/your-tool'

     registerRoutes(app: any, handler: ProxyHandler): void {
       // 注册路由
     }
   }
   ```
3. 在 `electron/main/services/proxy/index.ts` 中注册适配器：
   ```typescript
   import { YourToolAdapter } from './adapters/your-tool'
   registerAdapter(new YourToolAdapter())
   ```
4. 更新 `resources/tools.json` 添加工具配置
5. 提交 PR

### 3. Bug 报告

提交 Issue 时，请包含：

- **标题**：简洁描述问题
- **环境信息**：
  - 操作系统（Windows/Linux/macOS）
  - Node.js 版本
  - BaxCode 版本
- **复现步骤**：详细的操作步骤
- **期望行为**：你期望发生什么
- **实际行为**：实际发生了什么
- **截图/日志**：如果有的话

### 4. 文档改进

- 修正错别字
- 补充说明
- 添加示例
- 翻译文档

## 开发环境

### 环境要求

- Node.js 18+ LTS
- pnpm 8+（推荐）

### 安装依赖

```bash
pnpm install
```

### 启动开发

```bash
pnpm dev
```

### 运行测试

```bash
# 单元测试
pnpm test

# E2E 测试
pnpm test:e2e
```

### 代码检查

```bash
# ESLint
pnpm lint

# TypeScript 类型检查
pnpm typecheck
```

## 代码规范

- 使用 TypeScript 严格模式
- 遵循项目 ESLint 配置
- 组件使用函数式组件 + Hooks
- 状态管理使用 Zustand
- 样式使用 CSS Modules 或内联样式

## Pull Request 要求

- ✅ 代码通过 ESLint 检查
- ✅ 代码通过 TypeScript 类型检查
- ✅ 所有测试通过
- ✅ 提交信息符合 Conventional Commits 规范
- ✅ 相关文档已更新（如果需要）
- ✅ 安全相关修改需额外 Code Review

## 行为准则

- 尊重所有参与者
- 接受建设性批评
- 专注于对社区最有利的事情
- 对他人表示同理心

## 问题？

如果你有任何问题，可以：

- 提交 Issue
- 发送邮件至 yebax@foxmail.com

感谢你的贡献！🎉
