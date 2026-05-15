# 分布式任务调度与工作流编排平台

一个功能完整的分布式任务调度平台，支持工作流编排、多租户隔离、监控告警等企业级功能。

## 核心功能

### 1. 工作流编排
- 可视化工作流编辑器（基于React Flow）
- 支持节点、边的拖拽编辑
- 工作流版本管理
- 条件分支判断
- 手动触发执行

### 2. 多租户隔离
- 租户级资源隔离
- 租户配额管理（任务数、并发数、执行次数）
- 租户管理员权限
- 租户操作审计日志

### 3. 任务调度
- 支持CRON、间隔、延迟等多种任务类型
- 任务黑名单时段设置
- 错过调度策略（补偿执行/跳过/等待下一周期）
- 任务版本管理与灰度发布

### 4. 监控告警
- 仪表盘展示执行统计数据
- 失败率、延迟、Worker离线等告警规则
- Webhook和邮件通知渠道
- 告警历史记录与确认机制

### 5. 死信队列
- 失败任务自动进入死信队列
- 支持批量重试和忽略
- 错误信息记录

## 技术栈

### 后端
- Node.js + Express + TypeScript
- PostgreSQL (数据持久化)
- Redis (缓存、分布式锁)
- JWT认证

### 前端
- React 18 + TypeScript
- Vite (构建工具)
- Tailwind CSS (样式框架)
- React Flow (工作流可视化)
- Recharts (图表库)
- Lucide React (图标库)

## 项目结构

```
s10/
├── src/
│   ├── controllers/       # API控制器
│   ├── models/           # 数据模型与业务逻辑
│   ├── routes/           # 路由定义
│   ├── middleware/       # 中间件
│   ├── services/         # 核心服务
│   ├── utils/            # 工具函数
│   └── index.ts         # 服务入口
├── frontend/             # 前端应用
│   ├── src/
│   │   ├── components/  # 通用组件
│   │   ├── pages/       # 页面组件
│   │   ├── contexts/    # React Context
│   │   ├── services/    # API服务
│   │   └── main.tsx     # 前端入口
│   ├── package.json
│   └── vite.config.ts
├── sql/                  # 数据库初始化脚本
├── docker-compose.yml
├── package.json
└── README.md
```

## 快速开始

### 前置要求
- Node.js 18+
- PostgreSQL 14+
- Redis 6+

### 数据库初始化

```bash
# 创建数据库并执行初始化脚本
psql -U postgres < sql/init.sql
```

### 后端启动

```bash
# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑.env文件，配置数据库和Redis连接信息

# 开发模式启动
npm run dev

# 生产模式构建与启动
npm run build
npm start
```

### 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 开发模式启动
npm run dev

# 生产构建
npm run build
```

### 使用Docker Compose启动

```bash
# 启动所有服务（PostgreSQL、Redis、后端、前端）
docker-compose up -d
```

## API文档

### 认证接口
- `POST /api/auth/login` - 用户登录
- `POST /api/auth/register` - 用户注册（仅超管）

### 任务接口
- `GET /api/tasks` - 获取任务列表
- `POST /api/tasks` - 创建任务
- `GET /api/tasks/:id` - 获取任务详情
- `PUT /api/tasks/:id` - 更新任务
- `DELETE /api/tasks/:id` - 删除任务
- `POST /api/tasks/:id/trigger` - 手动触发任务
- `GET /api/tasks/:id/versions` - 获取任务版本列表
- `POST /api/tasks/:id/versions` - 创建任务版本
- `POST /api/tasks/:id/canary` - 创建灰度发布配置

### 工作流接口
- `GET /api/workflows` - 获取工作流列表
- `POST /api/workflows` - 创建工作流
- `GET /api/workflows/:id` - 获取工作流详情
- `POST /api/workflows/:id/nodes` - 添加节点
- `POST /api/workflows/:id/edges` - 添加边
- `POST /api/workflows/:id/publish` - 发布工作流
- `POST /api/workflows/:id/trigger` - 触发工作流执行
- `GET /api/workflows/instances` - 获取工作流实例列表
- `GET /api/workflows/instances/:id` - 获取实例详情

### 租户管理接口（仅超管）
- `GET /api/tenants` - 获取租户列表
- `POST /api/tenants` - 创建租户
- `GET /api/tenants/:id` - 获取租户详情
- `PUT /api/tenants/:id/quotas` - 更新租户配额
- `GET /api/tenants/:id/stats` - 获取租户统计数据

### 告警接口
- `GET /api/alerts/dashboard` - 获取仪表盘数据
- `GET /api/alerts/rules` - 获取告警规则列表
- `POST /api/alerts/rules` - 创建告警规则
- `PUT /api/alerts/rules/:id` - 更新告警规则
- `DELETE /api/alerts/rules/:id` - 删除告警规则
- `GET /api/alerts/history` - 获取告警历史
- `POST /api/alerts/history/:id/acknowledge` - 确认告警

### 日历接口
- `GET /api/calendar/events` - 获取日历事件
- `GET /api/calendar/blackouts` - 获取黑名单时段
- `POST /api/calendar/blackouts` - 创建黑名单时段
- `PUT /api/calendar/blackouts/:id` - 更新黑名单时段
- `DELETE /api/calendar/blackouts/:id` - 删除黑名单时段

### Worker接口
- `GET /api/workers` - 获取Worker列表
- `POST /api/workers/register` - Worker注册
- `POST /api/workers/:id/heartbeat` - Worker心跳上报

### 死信队列接口
- `GET /api/dead-letter` - 获取死信队列消息
- `POST /api/dead-letter/:id/retry` - 重试单条消息
- `POST /api/dead-letter/:id/ignore` - 忽略单条消息

## 核心概念

### Worker
Worker是实际执行任务的节点，启动时需要指定所属租户ID，只接收该租户的任务。支持动态注册、心跳保活、任务负载均衡。

### 任务调度
调度器每秒Tick检查，支持分布式锁保证高可用。支持三种任务类型：
- CRON：基于CRON表达式定时执行
- 间隔：固定时间间隔执行
- 延迟：延迟一定时间后单次执行

### 工作流
工作流由多个节点和边组成DAG图，节点关联具体任务，边表示依赖关系。支持条件分支，基于上游任务输出决定下游执行路径。

### 灰度发布
新版本任务先按百分比流量灰度，监控新版本执行情况，失败率超过阈值自动回滚。

## 配置说明

### 环境变量
```env
# 服务配置
PORT=3000
NODE_ENV=development

# 数据库配置
DB_HOST=localhost
DB_PORT=5432
DB_NAME=task_scheduler
DB_USER=postgres
DB_PASSWORD=postgres

# Redis配置
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_DB=0

# JWT配置
JWT_SECRET=your-secret-key-here
JWT_EXPIRES_IN=24h

# 邮件配置（告警通知用）
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=alerts@example.com
SMTP_PASSWORD=password
SMTP_FROM=Task Scheduler <alerts@example.com>
```

## 开发说明

### 添加新的任务处理器
1. 在Worker SDK中注册处理器
2. 支持接收上下文参数和返回执行结果
3. 异常处理和重试机制

### 自定义告警规则
1. 在Alert模型中添加新的规则类型判断逻辑
2. 配置通知渠道和消息模板

## License
MIT
