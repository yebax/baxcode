# BaxCode 测试目录

本目录包含 BaxCode 的自动化回归测试，分为单元测试和 E2E 测试两层。

## 目录结构

```
tests/
├── unit/                    # Vitest 单元/集成测试
│   └── proxy/
│       └── claude-adapter.test.ts
├── e2e/                     # Playwright Electron E2E 测试
│   ├── helpers.ts
│   ├── app-launch.spec.ts
│   └── project-flow.spec.ts
└── README.md
```

## 运行测试

### 单元测试

```bash
pnpm test
```

带 UI 调试：

```bash
pnpm test:ui
```

### E2E 测试

E2E 测试需要先构建出渲染进程和主进程产物：

```bash
pnpm exec vite build
pnpm exec playwright install chromium   # 首次运行前安装浏览器
pnpm test:e2e
```

带 UI 调试：

```bash
pnpm test:e2e:ui
```

## 测试说明

- **单元测试**：聚焦主进程纯逻辑，如代理协议转换、配置加解密等。当前已实现 ClaudeAdapter 的 OpenAI/Anthropic 双向转换验证。
- **E2E 测试**：启动真实 Electron 应用，验证应用启动、项目创建等关键用户流程。测试通过 `ELECTRON_RENDERER_URL` 环境变量加载本地构建好的 `dist/index.html`。

## 添加新测试

- 单元测试：在 `tests/unit/` 下按模块创建 `*.test.ts`，使用 `vitest` 语法。
- E2E 测试：在 `tests/e2e/` 下创建 `*.spec.ts`，使用 `getMainWindow()` 获取应用主窗口，避免 DevTools 窗口干扰。
