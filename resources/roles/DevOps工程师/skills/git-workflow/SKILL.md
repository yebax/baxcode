---
name: git-workflow
description: Git 最佳实践：提交规范、分支策略、协作流程
tags: ["git", "workflow"]
---

# Git 工作流技能

## 何时使用
提交代码、创建分支、解决冲突、编写 PR 时使用此技能。

## Conventional Commits 规范

### 格式
```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

### 类型
| 类型 | 说明 | 示例 |
|------|------|------|
| feat | 新功能 | feat(auth): 添加 OAuth2 登录 |
| fix | 修复 | fix(api): 修复分页偏移错误 |
| docs | 文档 | docs(readme): 更新安装说明 |
| style | 格式 | style: 修复缩进 |
| refactor | 重构 | refactor(utils): 提取验证函数 |
| perf | 性能 | perf(list): 启用虚拟滚动 |
| test | 测试 | test(auth): 补充登录测试 |
| chore | 杂项 | chore: 升级依赖版本 |

## 分支策略
- `main` / `master`: 生产分支，只接受 PR 合并
- `develop`: 开发分支（可选）
- `feat/xxx`: 功能分支
- `fix/xxx`: 修复分支
- `release/x.x.x`: 发布分支

## PR 描述模板
```markdown
## 变更说明
简述做了什么、为什么做。

## 变更类型
- [ ] 新功能
- [ ] Bug 修复
- [ ] 重构
- [ ] 文档更新

## 测试
- [ ] 单元测试通过
- [ ] 手动测试通过

## 截图（如有 UI 变更）
```

## .gitignore 规则
- 环境变量文件 (.env*)
- 依赖目录 (node_modules)
- 构建产物 (dist, build)
- IDE 配置 (.vscode, .idea)
- 系统文件 (.DS_Store, Thumbs.db)
- 日志文件 (*.log)

## 约束
- 提交信息必须遵循 Conventional Commits
- 每个提交只做一件事
- 不提交敏感信息
