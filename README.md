# 个人财务管家桌面应用

一个功能完整的个人财务管理桌面应用，使用 Electron + React 18 + TypeScript + SQLite 技术栈开发。

## 功能特性

### 1. 交易记录管理
- ✅ 添加、编辑、删除交易记录
- ✅ 支持收入/支出/转账三种类型
- ✅ 按日期范围、分类、账户、标签筛选
- ✅ 按月分组显示，显示每月小计
- ✅ 快速重复录入上一条交易
- ✅ 支持备注模糊搜索

### 2. 账本管理
- ✅ 创建多个账本（个人账本、家庭账本、旅行账本等）
- ✅ 设置货币类型、封面颜色和图标
- ✅ 账本间快速切换
- ✅ 删除账本时自动清理相关数据

### 3. 账户管理
- ✅ 支持多种账户类型：现金、银行卡、信用卡、支付宝、微信支付、投资账户
- ✅ 账户间资金转账
- ✅ 自动计算账户余额
- ✅ 支持账户初始余额设置

### 4. 预算管理
- ✅ 每月为支出分类设置预算
- ✅ 预算进度条可视化（颜色随使用率变化）
- ✅ 超支警示和超出金额显示
- ✅ 年度预算概览表格

### 5. 仪表盘与报表
- ✅ 当月收支概览卡片
- ✅ 最近交易列表
- ✅ 月度收支趋势折线图（近6个月）
- ✅ 支出分类饼图
- ✅ 年度报告柱状图
- ✅ 分类汇总报告
- ✅ PDF报表导出

### 6. 数据导入导出
- ✅ CSV文件导入，支持字段映射配置
- ✅ 数据预览和校验
- ✅ 导入错误提示
- ✅ SQLite事务保证数据一致性
- ✅ CSV格式导出
- ✅ PDF格式导出

## 技术栈

### 前端
- **Electron** - 跨平台桌面应用框架
- **React 18** - UI框架
- **TypeScript** - 类型安全
- **Tailwind CSS** - 样式框架
- **React Router** - 路由管理
- **Recharts** - 图表库
- **Day.js** - 日期处理

### 后端/数据层
- **SQLite (better-sqlite3)** - 本地数据库
- **jsPDF + jspdf-autotable** - PDF生成
- **Papa Parse** - CSV解析
- **IPC通信** - 主进程与渲染进程通信

## 项目结构

```
s8/
├── electron/
│   ├── main.ts              # Electron主进程入口
│   ├── preload.ts           # 预加载脚本，暴露API
│   └── database/
│       ├── init.ts          # 数据库初始化
│       └── handlers.ts      # 数据库操作IPC处理器
├── src/
│   ├── main.tsx             # React应用入口
│   ├── App.tsx              # 主应用组件
│   ├── index.css            # 全局样式
│   ├── types/
│   │   └── index.ts         # 类型定义
│   ├── context/
│   │   └── AppContext.tsx   # 全局状态
│   ├── components/
│   │   └── Layout.tsx       # 布局组件
│   └── pages/
│       ├── Dashboard.tsx    # 仪表盘
│       ├── Transactions.tsx # 交易记录
│       ├── Accounts.tsx     # 账户管理
│       ├── Budgets.tsx      # 预算管理
│       ├── Books.tsx        # 账本管理
│       ├── Reports.tsx      # 财务报表
│       └── ImportExport.tsx # 导入导出
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── postcss.config.js
```

## 数据库设计

### 核心表
- **books** - 账本表
- **accounts** - 账户表
- **categories** - 分类表（支持多级）
- **transactions** - 交易记录表
- **budgets** - 预算表
- **tags** - 标签表

### 关键设计
- 金额使用整数分存储，避免浮点精度问题
- 使用外键关联保证数据完整性
- 合理的索引设计提升查询性能
- 支持事务操作保证数据一致性

## 安装与运行

### 环境要求
- Node.js >= 18
- npm 或 yarn

### 安装依赖
```bash
cd s8
npm install
```

### 开发模式
```bash
npm run dev
```

### 构建应用
```bash
npm run build
```

### 代码检查
```bash
npm run lint
```

## 使用说明

### 首次使用
1. 应用首次启动会自动创建默认账本和示例账户
2. 默认分类包括：工资薪水、餐饮美食、交通出行、购物消费等
3. 可以在"账本管理"中创建新的账本

### 添加交易
1. 点击"交易记录"页面右上角"添加交易"
2. 选择交易类型（收入/支出/转账）
3. 选择分类和账户
4. 输入金额和日期
5. 可选：添加备注

### 设置预算
1. 进入"预算管理"页面
2. 选择月份
3. 点击"添加预算"为各个分类设置预算金额
4. 仪表盘会显示预算使用进度

### 导入数据
1. 准备CSV文件，包含日期、类型、分类、账户、金额、备注等列
2. 进入"导入导出"页面
3. 上传CSV文件
4. 配置字段映射
5. 点击"开始导入"

## 开发说明

### IPC通信
所有数据库操作通过IPC进行：
```typescript
// 渲染进程调用
const result = await window.electronAPI.transactions.getAll(filters);
```

### 数据格式
- 金额：以分为单位的整数（避免浮点精度问题）
- 日期：YYYY-MM-DD 格式字符串
- 分类：支持多级嵌套

### 数据库路径
- Windows: `%APPDATA%/personal-finance-manager/finance.db`
- macOS: `~/Library/Application Support/personal-finance-manager/finance.db`
- Linux: `~/.config/personal-finance-manager/finance.db`

## 注意事项

1. **数据备份**：建议定期导出CSV或PDF备份数据
2. **金额精度**：所有金额以分为单位存储，显示时转换为元
3. **删除操作**：删除账本或账户会级联删除相关交易，请谨慎操作
4. **转账操作**：转账会自动创建两条关联的交易记录

## 许可证

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request！
