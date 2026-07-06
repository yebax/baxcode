---
name: performance-tuning
description: 数据驱动的性能优化，带测量和验证
tags: ["performance", "optimization"]
---

# 性能调优技能

## 何时使用
性能问题诊断、瓶颈分析、优化实施时使用此技能。

## 诊断流程
1. **基准测量**: 记录当前性能指标
2. **瓶颈定位**: 找到最耗时的操作
3. **优化实施**: 针对瓶颈采取措施
4. **效果验证**: 对比优化前后数据

## 前端优化

### 加载性能
- 代码分割（dynamic import）
- 路由级懒加载
- 图片优化（WebP、懒加载、响应式）
- 字体优化（subset、preload）
- 资源压缩（gzip/brotli）

### 运行时性能
- 虚拟滚动（大列表）
- 防抖/节流（高频事件）
- useMemo/useCallback（避免重渲染）
- Web Worker（CPU 密集计算）
- requestAnimationFrame（动画）

### 渲染性能
- 减少 DOM 节点
- 避免强制同步布局
- 使用 CSS contain
- 减少重绘和回流

## 后端优化

### 数据库
- 查询分析（EXPLAIN）
- 索引优化
- 连接池配置
- 读写分离
- 缓存策略（Redis）

### API
- 响应压缩
- 分页查询
- 批量操作
- 异步处理
- CDN 静态资源

## 输出格式
```markdown
### 优化 #1: 列表虚拟滚动
- **指标**: 首屏渲染 2.3s → 0.4s
- **方法**: 引入 react-window 虚拟滚动
- **影响文件**: src/components/List.tsx
- **验证**: Lighthouse Performance 评分 45 → 89
```

## 约束
- 每个优化必须有数据支撑
- 不牺牲可读性换取微小性能提升
- 优化后功能测试必须通过
