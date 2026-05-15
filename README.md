# 智能客服工单系统

一个企业级智能客服工单系统，用于统一管理客户服务请求的全生命周期。

## 功能特性

### 1. 多渠道工单接入
- **邮件接入**：通过IMAP协议监听新邮件自动创建工单
- **在线聊天接入**：网站嵌入聊天Widget，访客提交对话后自动生成工单
- **电话接入**：对接CTI系统，通话结束后根据IVR按键选择和通话摘要生成工单
- **社交媒体接入**：监听指定Twitter账号和Facebook页面的提及和私信
- **API接入**：提供RESTful API供其他系统调用创建工单

### 2. 工单全生命周期管理
- 自动生成工单号（TK + YYYYMMDD + 4位流水）
- 完整的工单字段：标题、描述、客户信息、优先级、分类、指派人等
- 工单状态流转：新建 → 待分配 → 处理中 → 待客户回复 → 已解决 → 已关闭
- SLA管理：根据优先级设定响应/解决时间，超时自动告警
- 活动记录：完整记录工单的所有操作历史

### 3. 智能路由与分配
- 基于规则的自动分配
- 技能匹配：客服技能标签与工单分类匹配
- 负载均衡：考虑客服当前工单数量
- 手动分配与转派

### 4. 客服工作台
- 工单队列：支持多条件筛选、搜索、排序
- 工单详情：完整信息展示与编辑
- 富文本回复编辑器
- 快捷回复模板
- 内部备注功能

### 5. 知识库管理
- 多级分类树组织
- 全文搜索（PostgreSQL tsvector）
- 文章浏览与反馈统计
- 与工单联动：一键插入知识库文章链接

### 6. 数据分析与报表
- 实时数据看板：今日工单量、待处理数、平均响应时间、SLA达标率
- 工单趋势图：日/周/月创建量与解决量对比
- 客服绩效报表：处理工单数、响应时间、解决时间、满意度
- 支持按日期范围筛选

## 技术栈

### 后端
- **Node.js 18+** - 运行环境
- **Express** - Web框架
- **PostgreSQL 14+** - 关系型数据库
- **Redis 6+** - 缓存与序列生成
- **Sequelize** - ORM框架
- **JWT** - 身份认证
- **WebSocket** - 实时通知推送
- **IMAPFlow** - 邮件监听

### 前端
- **React 18** - UI框架
- **TypeScript** - 类型安全
- **Ant Design 5.x** - UI组件库
- **ECharts 5** - 图表可视化
- **React Router** - 路由管理
- **Axios** - HTTP客户端
- **React Quill** - 富文本编辑器

## 项目结构

```
s12/
├── backend/
│   ├── src/
│   │   ├── config/          # 配置文件
│   │   ├── models/          # Sequelize模型
│   │   ├── controllers/     # 控制器
│   │   ├── routes/          # 路由
│   │   ├── services/        # 业务服务
│   │   ├── middleware/      # 中间件
│   │   ├── socket/          # WebSocket
│   │   └── index.ts         # 入口文件
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── pages/           # 页面组件
│   │   ├── components/      # 公共组件
│   │   ├── services/        # API服务
│   │   ├── store/           # 状态管理
│   │   ├── types/           # 类型定义
│   │   └── main.tsx         # 入口文件
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── Dockerfile
├── sql/
│   └── init.sql             # 数据库初始化脚本
├── docker-compose.yml
└── README.md
```

## 快速开始

### 使用Docker Compose（推荐）

```bash
# 进入项目目录
cd s12

# 启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f
```

访问：
- 前端应用：http://localhost:5173
- 后端API：http://localhost:3000

### 本地开发

#### 后端

```bash
cd backend
npm install
cp .env.example .env
# 编辑.env配置数据库和Redis连接
npm run dev
```

#### 前端

```bash
cd frontend
npm install
npm run dev
```

## 默认账号

系统预置以下测试账号：

| 用户名 | 密码 | 角色 | 说明 |
|--------|------|------|------|
| admin | admin123 | 管理员 | 系统管理员 |
| supervisor1 | admin123 | 主管 | 客服主管 |
| agent1 | admin123 | 客服 | 客服人员 |
| agent2 | admin123 | 客服 | 客服人员 |
| kadmin | admin123 | 知识库管理员 | 知识库管理 |

## API文档

### 认证接口
- `POST /api/v1/auth/login` - 用户登录
- `GET /api/v1/auth/me` - 获取当前用户信息

### 工单接口
- `GET /api/v1/tickets` - 获取工单列表
- `POST /api/v1/tickets` - 创建工单
- `GET /api/v1/tickets/:id` - 获取工单详情
- `PUT /api/v1/tickets/:id/status` - 更新工单状态
- `PUT /api/v1/tickets/:id/assign` - 分配工单
- `POST /api/v1/tickets/:id/replies` - 添加回复/备注

### 知识库接口
- `GET /api/v1/knowledge/search` - 搜索文章
- `GET /api/v1/knowledge/categories` - 获取分类列表
- `GET /api/v1/knowledge/:id` - 获取文章详情
- `POST /api/v1/knowledge` - 创建文章
- `PUT /api/v1/knowledge/:id` - 更新文章
- `POST /api/v1/knowledge/:id/feedback` - 提交反馈

### 报表接口
- `GET /api/v1/reports/dashboard` - 看板数据
- `GET /api/v1/reports/ticket-trend` - 工单趋势
- `GET /api/v1/reports/agent-performance` - 客服绩效

### 外部API
- `POST /api/v1/external/tickets` - 创建工单（无需认证）
- `GET /api/v1/external/tickets/:ticketNumber/status` - 查询工单状态

## SLA策略

| 优先级 | 首次响应时间 | 解决时间 |
|--------|-------------|---------|
| 紧急 | 15分钟 | 4小时 |
| 高 | 30分钟 | 8小时 |
| 中 | 2小时 | 24小时 |
| 低 | 4小时 | 48小时 |

## 工单状态说明

| 状态 | 说明 |
|------|------|
| new | 新建，刚创建的工单 |
| unassigned | 待分配，已创建但未指派给具体客服 |
| in_progress | 处理中，客服正在处理该工单 |
| waiting_on_customer | 待客户回复，已回复客户等待反馈 |
| resolved | 已解决，问题已处理完成 |
| closed | 已关闭，工单流程结束 |

## 环境变量

### 后端环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| PORT | 服务端口 | 3000 |
| DB_HOST | 数据库主机 | localhost |
| DB_PORT | 数据库端口 | 5432 |
| DB_NAME | 数据库名 | ticketing_system |
| DB_USER | 数据库用户 | ticketing_user |
| DB_PASSWORD | 数据库密码 | - |
| REDIS_HOST | Redis主机 | localhost |
| REDIS_PORT | Redis端口 | 6379 |
| JWT_SECRET | JWT密钥 | - |
| JWT_EXPIRES_IN | JWT过期时间 | 7d |

## 开发计划

- [ ] AI智能回复推荐
- [ ] 工单自动分类
- [ ] 满意度调查自动发送
- [ ] 移动端适配
- [ ] 数据导出功能
- [ ] 更多第三方渠道集成

## 许可证

MIT
