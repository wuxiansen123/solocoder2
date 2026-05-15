# 智慧城市交通可视化平台

基于 Node.js + React + Three.js + WebSocket + MQTT 的全栈智慧城市交通可视化平台。

## 功能特性

### 🏙️ 3D 数字城市底座
- 基于 React Three Fiber 构建 3D 城市场景
- 建筑按高度渐变着色，使用 InstancedMesh 优化渲染
- 路网按等级渲染不同颜色和宽度
- OrbitControls 交互支持：旋转 / 缩放 / 平移
- 雾效提升视觉层次

### 🚗 实时交通流数据接入
- 后端 MQTT Broker 接入浮动车 GPS 数据
- 数据清洗：剔除异常点
- 地图匹配：将 GPS 点匹配到最近道路
- 计算路段平均速度和拥堵指数
- WebSocket 实时推送路况快照

### 🛣️ 路况热力图与道路着色
- 根据实时交通状态动态着色道路
- 畅通 (绿色) / 缓行 (黄色) / 拥堵 (橙色) / 严重拥堵 (红色)
- 支持按行政区划和道路等级筛选数据

### 🚙 车辆轨迹动画
- 2000 辆浮动车实时位置渲染
- InstancedMesh 批量渲染优化性能
- 车辆颜色按速度渐变
- 车辆朝向实时更新

### 🚨 交通事件管理
- 支持事故 / 施工 / 临时管制三类事件
- 3D 标记叠加在地图上
- 事件按类型区分颜色

### 📊 数据统计与控制面板
- 左侧统计面板：平均车速、拥堵路段占比、在线车辆数、事件总数
- 折线图展示近 1 小时平均车速变化趋势
- 饼图展示路况分布
- 右侧控制面板：行政区划筛选、道路等级筛选

## 技术栈

### 后端
- **Node.js** + **Express** + **TypeScript**
- **PostgreSQL** + **PostGIS** - 空间数据库
- **MQTT** (Mosca) - 消息队列
- **WebSocket** (ws) - 实时通信
- **Turf.js** - 空间分析

### 前端
- **React 18** + **TypeScript**
- **React Three Fiber** - 3D 渲染
- **Three.js** - WebGL 引擎
- **Recharts** - 数据可视化
- **Vite** - 构建工具

## 快速开始

### 使用 Docker Compose (推荐)

```bash
cd s11
docker-compose up -d
```

访问：
- 前端：http://localhost:3000
- 后端 API：http://localhost:3001

### 本地开发

#### 启动后端

```bash
cd backend
npm install
npm run dev
```

#### 启动前端

```bash
cd frontend
npm install
npm run dev
```

## 项目结构

```
s11/
├── backend/
│   ├── src/
│   │   ├── config/          # 配置文件
│   │   ├── controllers/     # API 控制器
│   │   ├── middleware/      # Express 中间件
│   │   ├── models/          # 数据模型
│   │   ├── routes/          # API 路由
│   │   ├── services/        # 核心服务
│   │   ├── types/           # TypeScript 类型定义
│   │   └── index.ts         # 应用入口
```

## 主要功能模块

### 后端服务模块

1. **MQTT Service** - MQTT Broker 服务
   - 接收 GPS 原始数据
   - 发布清洗后的数据

2. **Simulator Service** - 模拟数据生成器
   - 2000 辆车模拟行驶轨迹
   - 交通事件随机生成
   - 道路网络数据生成

3. **Data Processor Service** - 数据处理服务
   - GPS 数据清洗
   - 地图匹配算法
   - 路况快照计算

4. **WebSocket Service** - WebSocket 服务
   - 客户端连接管理
   - 实时数据推送
   - 心跳检测

5. **Traffic Controller** - REST API 控制器
   - 道路数据查询
   - 事件查询与创建
   - 历史快照查询

### 前端模块

1. **Traffic Scene** - 3D 场景组件
   - 建筑渲染
   - 道路网络渲染
   - 车辆渲染
   - 事件标记

2. **Stats Panel** - 统计面板组件
   - 数据指标卡片
   - 折线图 / 饼图
   - 筛选控件

3. **WebSocket Service** - WebSocket 客户端
   - 实时数据接收
   - 连接管理
   - 自动重连

## 核心特性

### 实时数据流向

1. GPS 数据 → MQTT → 数据清洗 → 地图匹配 → 路况计算 → WebSocket → 前端渲染
2. 2000 辆车每 5 秒更新一次位置
3. 路况快照每 10 秒更新一次

### 性能优化

- 建筑使用 InstancedMesh 合并渲染
- 车辆使用 InstancedMesh 批量渲染
- Three.js 场景使用雾效优化远处渲染
- WebSocket 增量更新
- 按视距分级渲染

### 3D 渲染

- 城市建筑按高度渐变着色
- 道路按拥堵等级动态着色
- 车辆按速度着色
- 事件按类型着色
- 支持旋转 / 缩放 / 平移交互

## API 端点

### 道路数据
- `GET /api/traffic/roads` - 获取道路列表
- `GET /api/traffic/roads/:id` - 获取单条道路详情

### 交通事件
- `GET /api/traffic/events` - 获取事件列表
- `POST /api/traffic/events` - 创建新事件

### 历史数据
- `GET /api/traffic/snapshots` - 获取路况快照历史

### 行政区划
- `GET /api/traffic/districts` - 获取行政区划列表

## WebSocket 消息格式

### 路况快照
```json
{
  "type": "traffic_snapshot",
  "data": {
    "timestamp": 1234567890,
    "road_states": [
      {
        "road_id": "road_1",
        "speed": 45.5,
        "congestion_level": 1,
        "avg_speed": 45.5,
        "vehicle_count": 15
      }
    ],
    "avg_speed_total": 38.2,
    "congestion_ratio": 0.25,
    "vehicle_count": 1850,
    "congestion_count": 25,
    "total_roads": 100
  }
}
```

### 车辆位置
```json
{
  "type": "vehicle_positions",
  "data": [
    {
      "vehicle_id": "vehicle_1",
      "lng": 116.4,
      "lat": 39.9,
      "speed": 55.2,
      "direction": 90.5
    }
  ]
}
```

## Docker Compose

```bash
# 启动所有服务
docker-compose up -d

# 停止所有服务
docker-compose down

# 查看日志
docker-compose logs -f
```

## 开发说明

### 后端开发
- 环境变量：`.env.example` 复制为 `.env`
- 数据库：PostgreSQL + PostGIS
- MQTT 端口：1883
- WebSocket 端口：3002
- API 端口：3001

### 前端开发
- Vite 开发服务器端口：3000
- API 代理到 `http://localhost:3001`
- WebSocket 连接到 `ws://localhost:3002`

### 数据库
- 自动初始化道路表、事件表、快照表
- 支持 PostGIS 空间查询
- 自动创建索引优化查询性能
```

## 部署说明

### 使用 Docker Compose 一键部署

```bash
cd s11
docker-compose up -d
```

服务启动后访问：
- 前端：http://localhost:3000
- 后端 API：http://localhost:3001
- PostgreSQL：localhost:5432

### 本地开发环境

```bash
# 后端
cd backend
npm install
npm run dev

# 前端
cd frontend
npm install
npm run dev
```

## 核心功能说明

### 1. 3D 城市渲染
- 使用 React Three Fiber 构建 3D 场景
- 建筑按高度渐变着色，使用 InstancedMesh 优化渲染性能
- 道路按等级区分宽度和颜色
- 支持 OrbitControls 交互（旋转 / 缩放 / 平移）
- 雾效提升远处视觉层次

### 2. 实时交通数据流
- 后端 MQTT Broker 接收浮动车 GPS 数据
- 数据清洗：剔除经纬度越界和速度异常点
- 地图匹配：将 GPS 点匹配到最近道路链路
- 计算路段平均速度和拥堵指数
- 通过 WebSocket 实时推送给前端

### 3. 道路着色与热力图
- 根据拥堵等级动态着色道路
- 畅通 (绿色) / 缓行 (黄色) / 拥堵 (橙色) / 严重拥堵 (红色)
- 支持按行政区划和道路等级筛选

### 4. 车辆轨迹动画
- 2000 辆浮动车实时位置渲染
- 使用 InstancedMesh 批量渲染优化性能
- 车辆颜色按速度渐变
- 车辆朝向与行驶方向一致

### 5. 数据统计与控制面板
- 左侧统计面板：平均车速、拥堵路段占比、在线车辆数、事件总数
- 折线图展示近 1 小时平均车速变化趋势
- 饼图展示路况分布
- 右侧控制面板：行政区划筛选、道路等级筛选

## API 文档

### 道路接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/traffic/roads | 获取道路列表（支持 district、level 筛选） |
| GET | /api/traffic/roads/:id | 获取单条道路详情 |

### 事件接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/traffic/events | 获取事件列表（支持 status、type 筛选） |
| POST | /api/traffic/events | 创建新交通事件 |

### 历史数据接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/traffic/snapshots | 获取路况快照历史（支持时间范围筛选） |

### 行政区划接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/traffic/districts | 获取行政区划列表 |

## WebSocket 消息类型

| 类型 | 说明 | 频率 |
|------|------|------|
| traffic_snapshot | 路况快照 | 每 10 秒 |
| vehicle_positions | 车辆位置更新 | 每 5 秒 |
| ping / pong | 心跳检测 | 每 15 秒 |

## 环境变量

### 后端 (.env)
```env
PORT=3001
DB_HOST=postgres
DB_PORT=5432
DB_USER=traffic
DB_PASSWORD=traffic123
DB_NAME=smart_traffic
MQTT_PORT=1883
WS_PORT=3002
NODE_ENV=development
```

## 性能优化点

1. **3D 渲染优化**
   - 建筑使用 InstancedMesh 合并绘制
   - 车辆批量渲染减少 draw call
   - 雾效裁剪远处物体
   - 材质共享减少内存占用

2. **数据传输优化**
   - WebSocket 增量更新而非全量推送
   - 数据压缩减少传输体积
   - 按订阅条件过滤数据

3. **后端性能优化**
   - 数据库连接池复用
   - 空间索引优化查询
   - 批处理减少数据库操作

## 常见问题

### Q1: 前端连接 WebSocket 失败
A: 检查后端服务是否启动，确保 3002 端口开放。

### Q2: 车辆不显示移动
A: 检查模拟器服务是否正常运行，查看浏览器控制台日志。

### Q3: 3D 场景卡顿
A: 降低车辆渲染数量，或使用更高配置的电脑。

## 后续优化方向

1. 接入真实交通数据源
2. 添加历史数据回放功能
3. 支持更多维度的数据分析
4. 移动端适配
5. 增加交通预测功能
```

## License
MIT
```