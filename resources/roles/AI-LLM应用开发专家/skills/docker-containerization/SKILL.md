---
name: docker-containerization
description: Docker 最佳实践：开发和生产容器配置
tags: ["devops", "docker"]
---

# Docker 容器化技能

## 何时使用
编写 Dockerfile、docker-compose、容器化部署配置时使用此技能。

## Dockerfile 最佳实践

### 多阶段构建
```dockerfile
# 构建阶段
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build

# 生产阶段
FROM node:18-alpine AS production
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
COPY --from=builder --chown=nextjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
USER nextjs
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

### 层缓存优化
- 先复制 package.json，再复制源码
- 频繁变更的层放后面
- 合并 RUN 指令减少层数
- 使用 .dockerignore 排除无关文件

### 安全加固
- 使用非 root 用户运行
- 最小化基础镜像 (alpine, distroless)
- 不在镜像中存储密钥
- 定期更新基础镜像
- 扫描已知漏洞 (docker scout)

## docker-compose 模板
```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  db:
    image: postgres:15-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    healthcheck:
      test: ["CMD-SHELL", "pg_isready"]
```

## .dockerignore
```
node_modules
.git
.env*
*.md
dist
coverage
```

## 约束
- 生产镜像不包含开发依赖
- 敏感信息使用 secrets 或环境变量
- 每个服务一个容器
