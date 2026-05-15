-- ============================================
-- 数据库分区与归档优化脚本
-- 按月RANGE分区task_instances和dead_letter_tasks
-- ============================================

-- 1. 创建按月份分区的task_instances表
DROP TABLE IF EXISTS task_instances CASCADE;

CREATE TABLE task_instances (
    id SERIAL,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    scheduled_at TIMESTAMP NOT NULL,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    trace_id VARCHAR(36) NOT NULL,
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retry_count INTEGER NOT NULL DEFAULT 3,
    worker_id INTEGER,
    version_id INTEGER REFERENCES task_versions(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 创建当前月份和未来6个月的分区
CREATE OR REPLACE FUNCTION create_partition_for_month(p_date DATE)
RETURNS VOID AS $$
DECLARE
    v_start_date DATE := DATE_TRUNC('month', p_date)::DATE;
    v_end_date DATE := (DATE_TRUNC('month', p_date) + INTERVAL '1 month')::DATE;
    v_partition_name TEXT := 'task_instances_y' || EXTRACT(YEAR FROM p_date) || 'm' || LPAD(EXTRACT(MONTH FROM p_date)::TEXT, 2, '0');
BEGIN
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF task_instances 
         FOR VALUES FROM (%L) TO (%L)',
        v_partition_name, v_start_date, v_end_date
    );
END;
$$ LANGUAGE plpgsql;

-- 创建当前月和未来6个月的分区
SELECT create_partition_for_month((DATE_TRUNC('month', NOW()) + (i || ' months')::INTERVAL)::DATE)
FROM generate_series(0, 6) i;

-- 2. 创建自动创建下月分区的函数和定时任务
CREATE OR REPLACE FUNCTION create_next_month_partition()
RETURNS VOID AS $$
DECLARE
    v_next_month DATE := (DATE_TRUNC('month', NOW()) + INTERVAL '1 month')::DATE;
BEGIN
    PERFORM create_partition_for_month(v_next_month);
END;
$$ LANGUAGE plpgsql;

-- 3. 创建归档表
CREATE TABLE task_instances_archived (
    LIKE task_instances INCLUDING ALL
);

-- 4. 创建归档函数（归档6个月前的数据）
CREATE OR REPLACE FUNCTION archive_old_data()
RETURNS INTEGER AS $$
DECLARE
    v_cutoff_date TIMESTAMP := NOW() - INTERVAL '6 months';
    v_moved_count INTEGER := 0;
    v_partition_name TEXT;
BEGIN
    FOR v_partition_name IN
        SELECT table_name
        FROM information_schema.tables
        WHERE table_name LIKE 'task_instances_y%'
          AND table_name < 'task_instances_y' || TO_CHAR(v_cutoff_date, 'YYYY') || 'm' || LPAD(TO_CHAR(v_cutoff_date, 'MM'), 2, '0')
        ORDER BY table_name
    LOOP
        -- 移动数据到归档表
        EXECUTE format(
            'WITH moved AS (
                DELETE FROM %I WHERE created_at < %L RETURNING *
             )
             INSERT INTO task_instances_archived SELECT * FROM moved',
            v_partition_name, v_cutoff_date
        );
        
        GET DIAGNOSTICS v_moved_count = v_moved_count + ROW_COUNT;
        
        -- 删除空分区
        EXECUTE format('DROP TABLE IF EXISTS %I', v_partition_name);
    END LOOP;
    
    RETURN v_moved_count;
END;
$$ LANGUAGE plpgsql;

-- 5. dead_letter_tasks分区
DROP TABLE IF EXISTS dead_letter_tasks CASCADE;

CREATE TABLE dead_letter_tasks (
    id SERIAL,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    task_instance_id INTEGER,
    task_name VARCHAR(255) NOT NULL,
    params JSONB DEFAULT '{}',
    failure_reason TEXT,
    failed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    retry_count INTEGER NOT NULL DEFAULT 0,
    processed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 创建DLQ分区函数
CREATE OR REPLACE FUNCTION create_dlq_partition_for_month(p_date DATE)
RETURNS VOID AS $$
DECLARE
    v_start_date DATE := DATE_TRUNC('month', p_date)::DATE;
    v_end_date DATE := (DATE_TRUNC('month', p_date) + INTERVAL '1 month')::DATE;
    v_partition_name TEXT := 'dead_letter_tasks_y' || EXTRACT(YEAR FROM p_date) || 'm' || LPAD(EXTRACT(MONTH FROM p_date)::TEXT, 2, '0');
BEGIN
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF dead_letter_tasks 
         FOR VALUES FROM (%L) TO (%L)',
        v_partition_name, v_start_date, v_end_date
    );
END;
$$ LANGUAGE plpgsql;

-- 初始化DLQ分区
SELECT create_dlq_partition_for_month((DATE_TRUNC('month', NOW()) + (i || ' months')::INTERVAL)::DATE)
FROM generate_series(0, 6) i;

-- 6. 物化视图：每日任务统计
CREATE MATERIALIZED VIEW daily_task_stats AS
SELECT
    tenant_id,
    DATE(created_at) AS stat_date,
    status,
    COUNT(*) AS execution_count,
    AVG(EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) AS avg_duration_ms,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) AS p99_duration_ms
FROM task_instances
WHERE completed_at IS NOT NULL
GROUP BY tenant_id, DATE(created_at), status
WITH DATA;

-- 创建物化视图索引
CREATE INDEX idx_daily_task_stats_tenant_date ON daily_task_stats(tenant_id, stat_date);
CREATE UNIQUE INDEX idx_daily_task_stats_unique ON daily_task_stats(tenant_id, stat_date, status);

-- 7. 刷新物化视图函数（每5分钟调用）
CREATE OR REPLACE FUNCTION refresh_daily_stats()
RETURNS VOID AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY daily_task_stats;
END;
$$ LANGUAGE plpgsql;

-- 8. task_logs分区
DROP TABLE IF EXISTS task_logs CASCADE;

CREATE TABLE task_logs (
    id SERIAL,
    tenant_id INTEGER REFERENCES tenants(id),
    instance_id INTEGER,
    trace_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(20) NOT NULL,
    content TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 创建task_logs分区函数
CREATE OR REPLACE FUNCTION create_log_partition_for_month(p_date DATE)
RETURNS VOID AS $$
DECLARE
    v_start_date DATE := DATE_TRUNC('month', p_date)::DATE;
    v_end_date DATE := (DATE_TRUNC('month', p_date) + INTERVAL '1 month')::DATE;
    v_partition_name TEXT := 'task_logs_y' || EXTRACT(YEAR FROM p_date) || 'm' || LPAD(EXTRACT(MONTH FROM p_date)::TEXT, 2, '0');
BEGIN
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF task_logs 
         FOR VALUES FROM (%L) TO (%L)',
        v_partition_name, v_start_date, v_end_date
    );
END;
$$ LANGUAGE plpgsql;

-- 初始化task_logs分区
SELECT create_log_partition_for_month((DATE_TRUNC('month', NOW()) + (i || ' months')::INTERVAL)::DATE)
FROM generate_series(0, 6) i;

-- 9. 创建分区维护函数（每月1号执行）
CREATE OR REPLACE FUNCTION monthly_partition_maintenance()
RETURNS VOID AS $$
BEGIN
    -- 创建下月分区
    PERFORM create_next_month_partition();
    
    -- 归档6个月前数据
    PERFORM archive_old_data();
    
    -- 刷新统计视图
    PERFORM refresh_daily_stats();
END;
$$ LANGUAGE plpgsql;

-- 10. 重建索引
CREATE INDEX idx_task_instances_tenant_status ON task_instances(tenant_id, status);
CREATE INDEX idx_task_instances_trace_id ON task_instances(trace_id);
CREATE INDEX idx_task_instances_created_at ON task_instances(created_at);
CREATE INDEX idx_dead_letter_tasks_created_at ON dead_letter_tasks(created_at);
CREATE INDEX idx_task_logs_created_at ON task_logs(created_at);
CREATE INDEX idx_task_logs_trace_id ON task_logs(trace_id);
