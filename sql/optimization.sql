-- =========================================================
-- 企业级项目管理平台 - 数据库优化脚本
-- 目标: 提升查询性能, 减少IO, 支持大规模数据
-- =========================================================

SET statement_timeout = 0;
SET lock_timeout = 0;

-- =========================================================
-- 1. 任务表索引优化
-- =========================================================

-- 任务列表高频查询联合索引
-- 场景: project_id + status + priority (任务列表筛选)
CREATE INDEX IF NOT EXISTS idx_tasks_project_status_priority 
ON tasks (project_id, status, priority)
WHERE deleted_at IS NULL;

-- 场景: project_id + assignee_id (我的任务)
CREATE INDEX IF NOT EXISTS idx_tasks_project_assignee 
ON tasks (project_id, assignee_id)
WHERE deleted_at IS NULL;

-- 场景: project_id + creator_id (我创建的任务)
CREATE INDEX IF NOT EXISTS idx_tasks_project_creator 
ON tasks (project_id, creator_id)
WHERE deleted_at IS NULL;

-- 场景: project_id + due_date (截止时间排序/查询)
CREATE INDEX IF NOT EXISTS idx_tasks_project_due_date 
ON tasks (project_id, due_date)
WHERE deleted_at IS NULL;

-- 场景: project_id + created_at DESC (游标分页)
CREATE INDEX IF NOT EXISTS idx_tasks_project_created_desc 
ON tasks (project_id, created_at DESC, id DESC)
WHERE deleted_at IS NULL;

-- 场景: project_id + updated_at DESC (最新更新)
CREATE INDEX IF NOT EXISTS idx_tasks_project_updated_desc 
ON tasks (project_id, updated_at DESC, id DESC)
WHERE deleted_at IS NULL;

-- 场景: 搜索任务标题 (GIN索引)
CREATE INDEX IF NOT EXISTS idx_tasks_title_gin 
ON tasks USING gin (title gin_trgm_ops)
WHERE deleted_at IS NULL;

-- 场景: 进度筛选
CREATE INDEX IF NOT EXISTS idx_tasks_progress 
ON tasks (project_id, progress)
WHERE deleted_at IS NULL AND status NOT IN ('completed', 'cancelled');

-- =========================================================
-- 2. 任务依赖索引优化
-- =========================================================

-- 场景: 查询任务的依赖
CREATE INDEX IF NOT EXISTS idx_task_deps_task 
ON task_dependencies (task_id);

-- 场景: 查询依赖于某任务的所有任务
CREATE INDEX IF NOT EXISTS idx_task_deps_depends_on 
ON task_dependencies (depends_on_task_id);

-- 场景: 项目级依赖查询
CREATE INDEX IF NOT EXISTS idx_task_deps_project 
ON task_dependencies (task_id, depends_on_task_id);

-- =========================================================
-- 3. 项目成员索引优化
-- =========================================================

-- 场景: team_id + role (团队成员查询)
CREATE INDEX IF NOT EXISTS idx_project_members_team_role 
ON project_members (team_id, role);

-- 场景: project_id + user_id (项目成员查询)
CREATE INDEX IF NOT EXISTS idx_project_members_project_user 
ON project_members (project_id, user_id);

-- 场景: user_id + role (我的项目)
CREATE INDEX IF NOT EXISTS idx_project_members_user_role 
ON project_members (user_id, role);

-- =========================================================
-- 4. 审计日志索引优化
-- =========================================================

-- 热表索引 (最近30天数据)
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc 
ON audit_logs (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_user 
ON audit_logs (organization_id, user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_resource 
ON audit_logs (organization_id, resource_type, resource_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action 
ON audit_logs (organization_id, action, created_at DESC);

-- 冷表索引 (归档数据)
CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_created 
ON audit_logs_archive (created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_org 
ON audit_logs_archive (organization_id, created_at DESC);

-- =========================================================
-- 5. 工作流索引优化
-- =========================================================

-- 场景: organization_id + project_type (工作流配置查询)
CREATE INDEX IF NOT EXISTS idx_workflow_configs_org_type 
ON workflow_configs (organization_id, project_type, version DESC)
WHERE is_active = true AND deleted_at IS NULL;

-- 场景: workflow_config_id (状态查询)
CREATE INDEX IF NOT EXISTS idx_workflow_states_config 
ON workflow_states (workflow_config_id, sort_order)
WHERE deleted_at IS NULL;

-- 场景: from_state_id (流转查询)
CREATE INDEX IF NOT EXISTS idx_workflow_transitions_from 
ON workflow_transitions (workflow_config_id, from_state_id)
WHERE deleted_at IS NULL;

-- =========================================================
-- 6. 项目索引优化
-- =========================================================

-- 场景: organization_id + status (项目列表)
CREATE INDEX IF NOT EXISTS idx_projects_org_status 
ON projects (organization_id, status, created_at DESC)
WHERE deleted_at IS NULL;

-- 场景: organization_id + owner_id (我的项目)
CREATE INDEX IF NOT EXISTS idx_projects_org_owner 
ON projects (organization_id, owner_id, created_at DESC)
WHERE deleted_at IS NULL;

-- =========================================================
-- 7. 通知索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_notifications_user_read 
ON notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_type 
ON notifications (user_id, type, created_at DESC);

-- =========================================================
-- 8. 文件索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_files_project 
ON files (project_id, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_files_task 
ON files (task_id, created_at DESC)
WHERE deleted_at IS NULL;

-- =========================================================
-- 9. 部分索引 (Partial Indexes) - 更精准的索引
-- =========================================================

-- 只索引未完成的任务 (占查询的80%以上)
CREATE INDEX IF NOT EXISTS idx_tasks_active 
ON tasks (project_id, status, due_date)
WHERE deleted_at IS NULL 
  AND status NOT IN ('completed', 'cancelled');

-- 只索引逾期任务
CREATE INDEX IF NOT EXISTS idx_tasks_overdue 
ON tasks (project_id, due_date)
WHERE deleted_at IS NULL 
  AND status NOT IN ('completed', 'cancelled')
  AND due_date < NOW();

-- 只索引高优先级任务
CREATE INDEX IF NOT EXISTS idx_tasks_high_priority 
ON tasks (project_id, priority, due_date)
WHERE deleted_at IS NULL 
  AND priority IN ('high', 'urgent')
  AND status NOT IN ('completed', 'cancelled');

-- =========================================================
-- 10. 覆盖索引 (Covering Indexes) - 避免回表
-- =========================================================

-- 任务列表查询覆盖索引 (直接返回所需字段)
CREATE INDEX IF NOT EXISTS idx_tasks_covering_list 
ON tasks (project_id, status, created_at DESC, id DESC)
INCLUDE (title, priority, assignee_id, due_date, progress)
WHERE deleted_at IS NULL;

-- 任务统计覆盖索引
CREATE INDEX IF NOT EXISTS idx_tasks_covering_stats 
ON tasks (project_id, status)
INCLUDE (priority, assignee_id, progress)
WHERE deleted_at IS NULL;

-- =========================================================
-- 11. 历史数据归档表
-- =========================================================

-- 已完成项目归档表
CREATE TABLE IF NOT EXISTS projects_archive (
  id INTEGER PRIMARY KEY,
  organization_id INTEGER NOT NULL,
  owner_id INTEGER,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50),
  start_date DATE,
  end_date DATE,
  progress INTEGER DEFAULT 0,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projects_archive_org 
ON projects_archive (organization_id, archived_at DESC);

-- 已完成任务归档表
CREATE TABLE IF NOT EXISTS tasks_archive (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL,
  parent_id INTEGER,
  creator_id INTEGER,
  assignee_id INTEGER,
  title VARCHAR(255),
  description TEXT,
  status VARCHAR(50),
  priority VARCHAR(50),
  progress INTEGER DEFAULT 0,
  start_date DATE,
  due_date DATE,
  completed_date DATE,
  estimated_hours INTEGER,
  actual_hours INTEGER,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tasks_archive_project 
ON tasks_archive (project_id, archived_at DESC);

-- =========================================================
-- 12. 审计日志冷热分离
-- =========================================================

-- 审计日志归档表 (冷存储)
CREATE TABLE IF NOT EXISTS audit_logs_archive (
  id INTEGER PRIMARY KEY,
  organization_id INTEGER NOT NULL,
  user_id INTEGER,
  action VARCHAR(100),
  resource_type VARCHAR(100),
  resource_id INTEGER,
  old_values JSONB,
  new_values JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP,
  archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================
-- 13. 性能分析视图
-- =========================================================

-- 慢查询统计视图
CREATE OR REPLACE VIEW v_slow_query_stats AS
SELECT 
  queryid,
  calls,
  total_time,
  mean_time,
  max_time,
  round((total_time / (SELECT SUM(total_time) FROM pg_stat_statements WHERE calls > 0)) * 100, 2) as time_percent
FROM pg_stat_statements
WHERE calls > 10
ORDER BY total_time DESC
LIMIT 20;

-- 索引使用情况视图
CREATE OR REPLACE VIEW v_index_usage AS
SELECT 
  schemaname,
  tablename,
  indexname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch,
  pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC;

-- 表膨胀情况视图
CREATE OR REPLACE VIEW v_table_bloat AS
SELECT 
  schemaname,
  tablename,
  pg_size_pretty(pg_table_size(quote_ident(schemaname) || '.' || quote_ident(tablename))) as table_size,
  pg_size_pretty(pg_total_relation_size(quote_ident(schemaname) || '.' || quote_ident(tablename))) as total_size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_table_size(quote_ident(schemaname) || '.' || quote_ident(tablename)) DESC;

-- =========================================================
-- 14. 归档存储过程
-- =========================================================

-- 项目归档存储过程
CREATE OR REPLACE PROCEDURE archive_completed_projects(
  p_archive_days INTEGER DEFAULT 90
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_archive_cutoff TIMESTAMP;
  v_archived_count INTEGER := 0;
BEGIN
  v_archive_cutoff := NOW() - INTERVAL '1 day' * p_archive_days;
  
  -- 归档已完成超过指定天数的项目
  INSERT INTO projects_archive (
    id, organization_id, owner_id, name, description, status,
    start_date, end_date, progress, created_at, updated_at, deleted_at
  )
  SELECT 
    id, organization_id, owner_id, name, description, status,
    start_date, end_date, progress, created_at, updated_at, deleted_at
  FROM projects
  WHERE status = 'completed'
    AND updated_at < v_archive_cutoff
    AND deleted_at IS NULL
    AND id NOT IN (SELECT id FROM projects_archive);
  
  GET DIAGNOSTICS v_archived_count = ROW_COUNT;
  
  -- 归档这些项目的任务
  INSERT INTO tasks_archive (
    id, project_id, parent_id, creator_id, assignee_id,
    title, description, status, priority, progress,
    start_date, due_date, completed_date, estimated_hours,
    actual_hours, created_at, updated_at, deleted_at
  )
  SELECT 
    t.id, t.project_id, t.parent_id, t.creator_id, t.assignee_id,
    t.title, t.description, t.status, t.priority, t.progress,
    t.start_date, t.due_date, t.completed_date, t.estimated_hours,
    t.actual_hours, t.created_at, t.updated_at, t.deleted_at
  FROM tasks t
  JOIN projects_archive pa ON t.project_id = pa.id
  WHERE t.id NOT IN (SELECT id FROM tasks_archive);
  
  COMMIT;
  
  RAISE NOTICE 'Archived % completed projects', v_archived_count;
END;
$$;

-- 审计日志归档存储过程
CREATE OR REPLACE PROCEDURE archive_audit_logs(
  p_archive_days INTEGER DEFAULT 30
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_archive_cutoff TIMESTAMP;
  v_archived_count INTEGER := 0;
BEGIN
  v_archive_cutoff := NOW() - INTERVAL '1 day' * p_archive_days;
  
  INSERT INTO audit_logs_archive (
    id, organization_id, user_id, action, resource_type,
    resource_id, old_values, new_values, ip_address,
    user_agent, created_at
  )
  SELECT 
    id, organization_id, user_id, action, resource_type,
    resource_id, old_values, new_values, ip_address,
    user_agent, created_at
  FROM audit_logs
  WHERE created_at < v_archive_cutoff
    AND id NOT IN (SELECT id FROM audit_logs_archive);
  
  GET DIAGNOSTICS v_archived_count = ROW_COUNT;
  
  -- 从热表删除已归档数据
  DELETE FROM audit_logs
  WHERE created_at < v_archive_cutoff
    AND id IN (SELECT id FROM audit_logs_archive);
  
  COMMIT;
  
  RAISE NOTICE 'Archived % audit logs', v_archived_count;
END;
$$;

-- =========================================================
-- 15. 自动分析和清理
-- =========================================================

-- 定期分析表 (确保统计信息最新)
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- =========================================================
-- 优化完成验证
-- =========================================================

DO $$
DECLARE
  v_count INTEGER;
BEGIN
  -- 检查索引创建情况
  SELECT COUNT(*) INTO v_count 
  FROM pg_indexes 
  WHERE tablename = 'tasks' 
    AND indexname LIKE 'idx_tasks_%';
  
  RAISE NOTICE 'Tasks table has % specialized indexes', v_count;
  
  -- 检查覆盖索引
  SELECT COUNT(*) INTO v_count
  FROM pg_indexes
  WHERE indexdef LIKE '%INCLUDE%';
  
  RAISE NOTICE 'Total covering indexes: %', v_count;
  
  RAISE NOTICE 'Database optimization completed successfully!';
END $$;
