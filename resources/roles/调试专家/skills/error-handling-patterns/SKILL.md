---
name: error-handling-patterns
description: 一致的错误处理、日志记录和恢复模式
tags: ["reliability", "patterns"]
---

# 错误处理模式技能

## 何时使用
设计错误处理策略、编写异常捕获、配置日志系统时使用此技能。

## 错误分类

### 用户错误 (4xx)
- 输入验证失败
- 权限不足
- 资源不存在
- 请求频率超限

### 系统错误 (5xx)
- 数据库连接失败
- 第三方服务不可用
- 内存溢出
- 未捕获异常

### 瞬时错误
- 网络超时
- 服务暂时不可用
- 锁竞争

## 前端错误处理

### React Error Boundary
```tsx
class ErrorBoundary extends React.Component<Props, State> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logErrorToService(error, info)
  }

  render() {
    if (this.state.hasError) return <ErrorFallback />
    return this.props.children
  }
}
```

### API 错误拦截
```typescript
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) redirectToLogin()
    if (error.response?.status >= 500) showServerError()
    return Promise.reject(error)
  }
)
```

## 后端错误处理

### 统一错误类
```typescript
class AppError extends Error {
  constructor(
    public code: string,
    public statusCode: number,
    message: string,
    public isOperational = true
  ) {
    super(message)
  }
}
```

### 重试策略（指数退避）
```typescript
async function retry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn()
    } catch (error) {
      if (i === maxRetries - 1) throw error
      await sleep(Math.pow(2, i) * 1000)
    }
  }
}
```

## 日志规范
- **ERROR**: 需要立即关注的错误
- **WARN**: 潜在问题，不影响功能
- **INFO**: 关键业务流程节点
- **DEBUG**: 开发调试信息

## 约束
- 不吞没异常（catch 块必须处理或记录）
- 不向用户暴露内部错误详情
- 操作性错误和程序错误分开处理
