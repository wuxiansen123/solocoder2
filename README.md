# AI 智能面试训练平台 - 高级功能版

基于 GPT 的 AI 面试训练平台，提供企业级组织管理、多种高级面试模式、题库系统、深度数据分析和多模态反馈。

## 核心功能

### 1. 企业组织管理
- **组织创建与管理**：企业用户可创建专属组织，设置行业和规模
- **成员角色管理**：支持三级角色 - 管理员、面试官、候选人
- **面试模板统一管理**：组织内共享面试模板，标准化评估标准
- **统计面板**：总面试数、平均分趋势、各维度能力对比雷达图、成员活跃度报表

### 2. 高级面试题型与模式
- **编程题**：集成 Monaco Editor 代码编辑器，支持 Python/JavaScript/Java，后端 Docker 沙箱执行代码
- **系统设计题**：Canvas 白板绘图模式，支持绘制系统架构图
- **情景判断题**：选择题形式，AI 自动批改并生成解释
- **压力面试模式**：AI 面试官持续追问打断，测试抗压能力
- **限时模式**：每道题设置回答时间上限，超时自动跳转
- **视频录制回放**：浏览器录制面试视频，面试结束后可查看录像与转写文本时间轴同步

### 3. 面试题库与智能推荐
- **公共题库**：按类型、岗位方向、难度、标签分类
- **智能推荐算法**：基于简历技能标签与题库题目标签的余弦相似度匹配
- **题目收藏与点赞**：用户可收藏和点赞喜欢的题目
- **热门题目展示**：按使用次数排序展示热门题目

### 4. 深度数据分析与对比
- **能力成长趋势**：追踪多次面试各维度评分的折线图变化
- **能力短板识别**：自动标记低于平均分的维度并推荐专题练习
- **岗位匹配度分析**：用户能力画像与目标岗位能力要求的多维度对比雷达图
- **面试对比功能**：选择 2-5 次面试进行各维度评分横向柱状对比

### 5. 多模态面试反馈
- **语音语调分析**：基于 librosa 库的音频特征分析
  - 语速（每分钟字数）
  - 停顿频率（>500ms 静音段计数）
  - 音量标准差（评估音量变化幅度）
  - 自信度综合评分
- **关键词命中分析**：检测回答中包含的技术关键词数量和覆盖率
- **示例优秀回答**：AI 为每个题目生成示范回答供参考
- **评分复议功能**：用户可申请 AI 重新评估并生成调整后的评分和说明

### 6. 通知与协作
- **实时通知推送**：WebSocket 实时推送面试完成、报告生成、任务分配、面试提醒等通知
- **导航栏徽标**：未读消息数显示
- **协作评论功能**：面试官可在报告每题下方添加文字评论和标注，候选人可查看和回复
- **分享链接**：生成带 token 加密的分享链接，外部用户无需登录即可查看报告（只读模式）

## 技术架构

### 后端技术栈
- **框架**：FastAPI + SQLAlchemy 异步
- **数据库**：PostgreSQL
- **AI 服务**：OpenAI GPT API
- **代码执行**：Docker 沙箱隔离
- **语音分析**：librosa 音频处理库
- **实时通信**：WebSocket

### 前端技术栈
- **框架**：React 18 + TypeScript
- **样式**：Tailwind CSS
- **图表**：Recharts
- **代码编辑器**：Monaco Editor
- **PDF 导出**：jsPDF + jspdf-autotable

## 项目结构

```
backend/
├── app/
│   ├── api/
│   │   ├── organizations.py    # 组织管理 API
│   │   ├── question_bank.py    # 题库 API
│   │   ├── analytics.py        # 数据分析 API
│   │   ├── notifications.py    # 通知系统 API
│   │   ├── interviews.py       # 面试管理 API（含视频上传）
│   │   └── ...
│   ├── models.py               # 数据库模型
│   ├── schemas.py              # Pydantic 模式
│   ├── llm_service.py          # LLM 服务（含追问和示例答案生成）
│   ├── voice_analysis.py       # 语音分析服务
│   ├── code_executor.py        # 代码执行服务
│   └── ...
└── requirements.txt

frontend/
├── src/
│   ├── pages/
│   │   ├── OrganizationDashboard.tsx  # 企业组织管理面板
│   │   ├── QuestionBank.tsx           # 题库页面
│   │   ├── AnalyticsDashboard.tsx     # 数据分析仪表板
│   │   ├── InterviewChat.tsx          # 面试对话页面（含白板/代码编辑）
│   │   ├── InterviewReport.tsx        # 面试报告页面
│   │   └── CreateInterview.tsx        # 创建面试页面
│   ├── services/
│   │   └── api.ts
│   ├── types/
│   └── ...
└── package.json
```

## 核心新增模型

### 组织相关
- **Organization**：组织信息表
- **OrganizationMember**：组织成员表
- **InterviewTemplate**：面试模板表
- **Invitation**：邀请记录表

### 题库相关
- **QuestionBank**：题库题目表
- **UserFavorite**：用户收藏表

### 数据相关
- **UserSkillSnapshot**：用户技能快照表

### 通知与协作
- **Notification**：系统通知表
- **ReportComment**：报告评论表

## 快速开始

### 后端启动
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 前端启动
```bash
cd frontend
npm install
npm run dev
```

### Docker 代码执行环境
确保 Docker 服务正在运行，代码执行服务会自动创建隔离容器。

## API 文档

启动后端后访问 `http://localhost:8000/docs` 查看完整的 Swagger API 文档。

## 特色功能亮点

1. **企业级多租户**：支持多组织隔离，完善的角色权限管理
2. **安全代码执行**：Docker 沙箱隔离，防止恶意代码执行
3. **智能推荐算法**：基于余弦相似度的题目智能匹配
4. **多模态分析**：文本评分 + 语音分析的综合评估
5. **实时协作**：WebSocket 通知 + 评论系统
6. **丰富的题型**：支持文本、编程、设计、选择等多种题型
