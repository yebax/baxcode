---
name: database-optimization
description: SQL 优化、索引设计和数据库迁移策略
tags: ["database", "performance"]
---

# 数据库优化技能

## 何时使用
SQL 性能优化、索引设计、数据库迁移、Schema 设计时使用此技能。

## SQL 优化

### EXPLAIN 分析
```sql
EXPLAIN ANALYZE SELECT * FROM orders WHERE user_id = 123;
```
关注点：
- 全表扫描 → 需要添加索引
- 文件排序 → 检查 ORDER BY 是否命中索引
- 临时表 → 考虑重写查询

### 常见优化
- 避免 `SELECT *`，只查需要的列
- 用 LIMIT 限制结果集
- 避免在 WHERE 中对列使用函数
- 批量插入代替循环单条插入
- 使用 EXISTS 代替 COUNT + 判断

## 索引设计

### 索引类型
| 类型 | 场景 | 示例 |
|------|------|------|
| B-Tree | 等值和范围查询 | 主键、外键、时间戳 |
| Hash | 等值查询 | 缓存键查找 |
| 全文索引 | 文本搜索 | 文章内容搜索 |
| 复合索引 | 多列查询 | (user_id, status) |

### 复合索引原则
- 最左前缀匹配
- 区分度高的列放前面
- 覆盖索引避免回表
- 避免冗余索引

### 索引检查清单
- [ ] 主键索引存在
- [ ] 外键列已建索引
- [ ] WHERE 条件列已建索引
- [ ] ORDER BY 列已建索引
- [ ] 无冗余索引

## N+1 查询检测
```typescript
// 错误：N+1 查询
const users = await User.findAll();
for (const user of users) {
  user.orders = await Order.findByUserId(user.id);
}

// 正确：JOIN 或批量查询
const users = await User.findAll({ include: ['orders'] });
```

## 迁移规范
```sql
-- UP
CREATE TABLE users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- DOWN
DROP TABLE IF EXISTS users;
```

## 约束
- 迁移必须有回滚脚本
- 大表变更需要分批执行
- 不在生产环境直接执行 DDL
