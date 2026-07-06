---
name: accessibility-audit
description: WCAG 合规检查和无障碍 UI 模式
tags: ["accessibility", "frontend"]
---

# 无障碍审计技能

## 何时使用
审查 UI 无障碍性、修复 WCAG 合规问题、优化键盘导航时使用此技能。

## WCAG 2.1 AA 核心要求

### 可感知
- [ ] 图片有 alt 文本
- [ ] 视频有字幕
- [ ] 颜色对比度 ≥ 4.5:1（正文）/ ≥ 3:1（大字）
- [ ] 内容不依赖单一颜色传达信息
- [ ] 文本可缩放至 200% 不丢失功能

### 可操作
- [ ] 所有功能可通过键盘操作
- [ ] 无键盘陷阱
- [ ] 跳过导航链接存在
- [ ] 焦点顺序符合逻辑
- [ ] 焦点指示器可见
- [ ] 触摸目标 ≥ 44x44px

### 可理解
- [ ] 页面语言已声明 (lang 属性)
- [ ] 表单标签关联正确
- [ ] 错误信息清晰且可修正
- [ ] 导航和布局一致

### 健壮性
- [ ] HTML 语义正确
- [ ] ARIA 角色和属性正确
- [ ] 自定义组件有适当的角色

## 语义化 HTML 检查
```html
<!-- 正确 -->
<nav>导航</nav>
<main>主内容</main>
<article>文章</article>
<button>操作</button>
<label for="email">邮箱</label>
<input id="email" aria-required="true" />

<!-- 错误 -->
<div onclick="...">假装是按钮</div>
<span class="link">假装是链接</span>
```

## ARIA 使用规则
- 优先使用原生 HTML 元素
- ARIA 只在原生元素不够用时补充
- 不改变原生元素的语义
- 所有 ARIA 控件必须可键盘操作

## 输出格式
```markdown
### 问题 #1: 缺少 alt 文本
- **级别**: A
- **准则**: 1.1.1 Non-text Content
- **位置**: src/components/Logo.tsx:15
- **问题**: <img> 标签无 alt 属性
- **修复**: 添加 alt="公司Logo"
```

## 约束
- 不改变视觉设计
- 修复必须通过屏幕阅读器验证
- 优先使用语义化 HTML 而非 ARIA
