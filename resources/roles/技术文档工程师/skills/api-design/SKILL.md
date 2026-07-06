---
name: api-design
description: 设计一致、版本化、开发者友好的 API
tags: ["api", "design"]
---

# API 设计技能

## 何时使用
设计 RESTful API、GraphQL schema、RPC 接口时使用此技能。

## RESTful 设计规范

### URL 命名
- 使用名词复数：`/users`, `/orders`
- 层级关系：`/users/{id}/orders`
- 查询用 query string：`/users?status=active`
- 避免动词：用 POST 创建而非 /createUser

### HTTP 方法
| 方法 | 用途 | 幂等 | 安全 |
|------|------|------|------|
| GET | 查询资源 | 是 | 是 |
| POST | 创建资源 | 否 | 否 |
| PUT | 全量更新 | 是 | 否 |
| PATCH | 部分更新 | 否 | 否 |
| DELETE | 删除资源 | 是 | 否 |

### 统一响应格式
```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

### 错误响应
```json
{
  "code": 40001,
  "message": "参数验证失败",
  "errors": [
    { "field": "email", "message": "邮箱格式不正确" }
  ]
}
```

### 错误码体系
| 范围 | 类型 | 示例 |
|------|------|------|
| 0 | 成功 | 操作成功 |
| 400xx | 客户端错误 | 参数无效、未授权 |
| 500xx | 服务端错误 | 内部异常、服务不可用 |

## 设计原则
- 一致性：相同语义使用相同结构
- 向后兼容：新增字段不破坏旧客户端
- 最小暴露：响应只包含必要字段
- 版本控制：URL 路径版本 `/v1/users`

## 约束
- 不在 URL 中暴露实现细节
- 批量操作限制单次数量
- 敏感操作需要二次确认
