# 智能客服工单系统 Bug 修复说明

## 概述
本文档记录了智能客服工单系统中两个关键Bug的修复方案和实现细节。

---

## Bug 1: 工单自动分配死循环和重复分配

### 问题描述
当客服在线状态切换后，系统会重新评估分配规则，导致工单在多个客服之间循环分配：
- 客服A离线 → 工单回退到待分配 → 分配给客服B
- 客服B离线 → 工单再次回退 → 分配给客服C
- 如所有客服都依次离线，工单将无限循环分配
- 同时存在并发分配风险，同一工单可能同时分配给两个客服

### 修复方案

#### 1. 数据库层修改 (`sql/extension.sql`)
新增字段：
- `last_assigned_at TIMESTAMP`: 记录上次分配时间
- `assign_count INTEGER DEFAULT 0`: 记录分配次数
- `assign_failed BOOLEAN DEFAULT false`: 标记分配失败，需人工介入

新增表：
- `assignment_notifications`: 存储分配失败通知记录

#### 2. 后端服务实现 (`backend/src/services/ticketAssignmentService.ts`)

**分配保护机制：**
- **30秒冷却期**：距离上次分配不足30秒的工单不再自动分配
- **5分钟分配限制**：同一工单5分钟内最多分配3次
- **Redis分布式锁**：使用 `assign:lock:{ticketId}` 防止并发分配
- **主管通知**：超过分配限制时自动通知主管人工处理

**核心逻辑：**
```typescript
// 检查是否可以分配工单
private async canAssignTicket(ticket: Ticket): Promise<{ canAssign: boolean; reason?: string }> {
  // 1. 检查是否已标记为分配失败
  if (ticket.assignFailed) return false;

  // 2. 检查30秒冷却期
  const timeSinceLastAssign = (now.getTime() - ticket.lastAssignedAt.getTime()) / 1000;
  if (timeSinceLastAssign < 30) return false;

  // 3. 检查5分钟内分配次数限制
  if (ticket.assignCount >= 3) return false;

  return true;
}
```

#### 3. RuleEngine 集成 (`backend/src/services/RuleEngine.ts`)
更新 assign 动作，使用新的 ticketAssignmentService，确保所有自动化规则触发的分配都受保护机制约束。

#### 4. 客服离线处理
- 客服离线时，仅将其名下工单状态重置为"待分配"
- **不自动触发重新分配**，由定时任务或人工统一处理
- 避免客服批量离线时引发分配风暴

### 验证场景
1. 连续将5个客服依次切换为离线，工单应在分配3次后自动停止
2. 同时触发两次分配请求，Redis锁应确保只有一次成功
3. 工单时间线不会被大量分配事件刷屏

---

## Bug 2: 知识库中文搜索返回空结果

### 问题描述
- 输入中文查询（如"如何重置密码"）时搜索无结果
- 英文关键词搜索正常工作
- 原因是PostgreSQL默认使用 `pg_catalog.english` 全文搜索配置，不支持中文分词

### 修复方案

#### 方案A: PostgreSQL zhparser 扩展（优先方案）
使用基于SCWS分词算法的zhparser扩展：

```sql
-- 1. 安装扩展
CREATE EXTENSION IF NOT EXISTS zhparser;

-- 2. 创建中文全文搜索配置
CREATE TEXT SEARCH CONFIGURATION chinese (PARSER = zhparser);
ALTER TEXT SEARCH CONFIGURATION chinese ADD MAPPING FOR n,v,a,i,e,l WITH simple;

-- 3. 添加search_vector字段和GIN索引
ALTER TABLE knowledge_articles ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (
  to_tsvector('chinese', coalesce(title,'') || ' ' || coalesce(content,''))
) STORED;
CREATE INDEX idx_knowledge_search_vector ON knowledge_articles USING GIN(search_vector);
```

#### 方案B: 应用层N-gram分词（备选方案）
当zhparser不可用时，自动回退到应用层分词方案：

**实现文件：** `backend/src/services/knowledgeSearchService.ts`

**分词策略：**
- **2-gram分词**：将"如何重置密码"拆分为["如何", "何重", "重置", "置密", "密码"]
- **中英文混合处理**：自动识别英文单词，保留完整词汇
- **停用词过滤**：过滤"的"、"了"、"是"等无意义词汇
- **AND查询构建**：所有关键词必须出现在标题或内容中

```typescript
// 示例：搜索"如何重置密码"
conditions = [
  { title ILIKE '%如何%' OR content ILIKE '%如何%' },
  { title ILIKE '%何重%' OR content ILIKE '%何重%' },
  { title ILIKE '%重置%' OR content ILIKE '%重置%' },
  // ...更多关键词
].AND()
```

#### 智能切换机制
```typescript
async search(query: string, limit: number = 20): Promise<KnowledgeArticle[]> {
  // 检查是否支持zhparser
  const supportsChineseSearch = await this.checkChineseSearchSupport();
  
  if (supportsChineseSearch) {
    return this.searchWithPostgreSQL(query, limit);  // 使用方案A
  } else {
    return this.searchWithILike(query, limit);        // 自动回退到方案B
  }
}
```

#### API 更新
更新了以下两个搜索API端点：
- `GET /api/v1/knowledge/search` - 管理后台搜索
- `GET /api/v1/portal/knowledge/search` - 客户门户搜索

### 验证场景
1. 搜索"如何重置密码"应返回相关文章
2. 搜索"登录失败"应返回相关文章
3. 中英文混合搜索正常工作

---

## 新增和修改的文件清单

### 数据库
- `sql/extension.sql` - 新增字段和中文搜索配置

### 后端模型
- `backend/src/models/Ticket.ts` - 新增分配相关字段
- `backend/src/models/AssignmentNotification.ts` - 新增分配通知模型
- `backend/src/models/index.ts` - 导出新模型

### 后端服务
- `backend/src/services/ticketAssignmentService.ts` - 新增工单分配服务
- `backend/src/services/knowledgeSearchService.ts` - 新增知识库搜索服务
- `backend/src/services/RuleEngine.ts` - 集成分配保护机制

### 后端控制器
- `backend/src/controllers/knowledgeController.ts` - 更新搜索API
- `backend/src/controllers/portalController.ts` - 更新门户搜索API

---

## 部署说明

### 1. 数据库迁移
执行 `sql/extension.sql` 中的新增字段和表结构：
```bash
psql -d your_database -f sql/extension.sql
```

### 2. zhparser 扩展安装（Docker环境）
如果使用Docker，需要构建包含zhparser的自定义PostgreSQL镜像：
```dockerfile
FROM postgres:15
RUN apt-get update && apt-get install -y postgresql-15-zhparser
```

### 3. 重启服务
部署后重启后端服务使更改生效。

### 4. （可选）初始化search_vector
如使用zhparser方案，需要为现有文章生成search_vector：
```typescript
// 调用服务方法批量更新
await knowledgeSearchService.updateSearchVectors();
```

---

## 回滚方案
如修复引入问题，可通过以下方式回滚：
1. 恢复数据库结构（移除新增字段）
2. 回滚代码到上一版本
3. 搜索API可临时恢复为简单ILIKE匹配
