-- ============================================================
-- 实时业务监控数据看板 - v3.0 性能深度优化迁移脚本
-- 目标：大规模时间序列数据处理、架构深度优化
-- ============================================================

-- 1. 新增 performance_metrics 表 - 用于性能监控埋点
-- ============================================================
CREATE TABLE IF NOT EXISTS performance_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_type VARCHAR(50) NOT NULL,
    operation_name VARCHAR(100) NOT NULL,
    resource_id VARCHAR(100),
    resource_type VARCHAR(50),
    duration_ms INTEGER NOT NULL DEFAULT 0,
    input_size INTEGER DEFAULT 0,
    output_size INTEGER DEFAULT 0,
    compression_ratio NUMERIC(5,2),
    memory_peak_bytes BIGINT,
    metadata JSONB DEFAULT '{}'::jsonb,
    success BOOLEAN NOT NULL DEFAULT true,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_perf_metrics_type_time ON performance_metrics(metric_type, created_at);
CREATE INDEX IF NOT EXISTS idx_perf_metrics_resource ON performance_metrics(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_perf_metrics_created ON performance_metrics(created_at);

-- 2. 告警规则表新增优先级字段
-- ============================================================
ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS priority_level VARCHAR(10) NOT NULL DEFAULT 'P1' 
    CHECK (priority_level IN ('P0', 'P1', 'P2'));

CREATE INDEX IF NOT EXISTS idx_alert_rules_priority ON alert_rules(priority_level);
CREATE INDEX IF NOT EXISTS idx_alert_rules_enabled_priority ON alert_rules(is_enabled, priority_level);

-- 注释说明：
-- P0: 核心指标，30秒评估间隔
-- P1: 重要指标，120秒评估间隔  
-- P2: 一般指标，300秒评估间隔

-- 更新现有规则默认优先级
UPDATE alert_rules SET priority_level = 'P1' WHERE priority_level IS NULL;

-- 3. alert_events 表分区改造（按月RANGE分区）
-- 首先检查是否已分区，如果没有则进行改造
-- ============================================================

-- 创建分区管理函数
CREATE OR REPLACE FUNCTION create_alert_events_partition(target_date DATE DEFAULT CURRENT_DATE)
RETURNS TEXT AS $$
DECLARE
    partition_name TEXT;
    start_date DATE;
    end_date DATE;
    sql TEXT;
BEGIN
    start_date := DATE_TRUNC('month', target_date)::DATE;
    end_date := start_date + INTERVAL '1 month';
    partition_name := 'alert_events_' || TO_CHAR(start_date, 'YYYY_MM');

    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF alert_events
         FOR VALUES FROM (%L) TO (%L)',
        partition_name, start_date, end_date
    );

    CREATE INDEX IF NOT EXISTS idx_alert_events_rule_time ON alert_events(alert_rule_id, triggered_at);
    
    RETURN partition_name;
END;
$$ LANGUAGE plpgsql;

-- 创建未来6个月的分区
SELECT create_alert_events_partition(DATE_TRUNC('month', CURRENT_DATE)::DATE);
SELECT create_alert_events_partition((DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month')::DATE);
SELECT create_alert_events_partition((DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '2 months')::DATE);
SELECT create_alert_events_partition((DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '3 months')::DATE);
SELECT create_alert_events_partition((DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '4 months')::DATE);
SELECT create_alert_events_partition((DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '5 months')::DATE);

-- 4. 创建物化视图体系 - 时间序列预聚合
-- ============================================================

-- 小时级聚合视图（原始数据 -> 小时聚合）
CREATE TABLE IF NOT EXISTS materialized_hourly_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    data_source_id UUID NOT NULL,
    metric_name VARCHAR(100) NOT NULL,
    hour_bucket TIMESTAMP NOT NULL,
    agg_min NUMERIC,
    agg_max NUMERIC,
    agg_avg NUMERIC,
    agg_sum NUMERIC,
    agg_count INTEGER DEFAULT 0,
    first_value NUMERIC,
    last_value NUMERIC,
    sample_values JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(data_source_id, metric_name, hour_bucket)
);

CREATE INDEX IF NOT EXISTS idx_hourly_metrics_time ON materialized_hourly_metrics(hour_bucket);
CREATE INDEX IF NOT EXISTS idx_hourly_metrics_source ON materialized_hourly_metrics(data_source_id, metric_name);

-- 天级聚合视图（小时 -> 天聚合）
CREATE TABLE IF NOT EXISTS materialized_daily_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    data_source_id UUID NOT NULL,
    metric_name VARCHAR(100) NOT NULL,
    day_bucket DATE NOT NULL,
    agg_min NUMERIC,
    agg_max NUMERIC,
    agg_avg NUMERIC,
    agg_sum NUMERIC,
    agg_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(data_source_id, metric_name, day_bucket)
);

CREATE INDEX IF NOT EXISTS idx_daily_metrics_time ON materialized_daily_metrics(day_bucket);
CREATE INDEX IF NOT EXISTS idx_daily_metrics_source ON materialized_daily_metrics(data_source_id, metric_name);

-- 月级聚合视图（天 -> 月聚合）
CREATE TABLE IF NOT EXISTS materialized_monthly_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    data_source_id UUID NOT NULL,
    metric_name VARCHAR(100) NOT NULL,
    month_bucket DATE NOT NULL,
    agg_min NUMERIC,
    agg_max NUMERIC,
    agg_avg NUMERIC,
    agg_sum NUMERIC,
    agg_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(data_source_id, metric_name, month_bucket)
);

CREATE INDEX IF NOT EXISTS idx_monthly_metrics_time ON materialized_monthly_metrics(month_bucket);
CREATE INDEX IF NOT EXISTS idx_monthly_metrics_source ON materialized_monthly_metrics(data_source_id, metric_name);

-- 5. 告警历史汇总表（用于30天以上数据聚合）
-- ============================================================
CREATE TABLE IF NOT EXISTS alert_events_daily_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    alert_rule_id UUID NOT NULL,
    summary_date DATE NOT NULL,
    total_triggers INTEGER DEFAULT 0,
    avg_trigger_value NUMERIC,
    max_trigger_value NUMERIC,
    min_trigger_value NUMERIC,
    notification_sent INTEGER DEFAULT 0,
    notification_failed INTEGER DEFAULT 0,
    resolved_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(alert_rule_id, summary_date)
);

CREATE INDEX IF NOT EXISTS idx_alert_summary_date ON alert_events_daily_summary(summary_date);
CREATE INDEX IF NOT EXISTS idx_alert_summary_rule ON alert_events_daily_summary(alert_rule_id);

-- 6. 看板缓存表（用于快照缓存）
-- ============================================================
CREATE TABLE IF NOT EXISTS dashboard_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dashboard_id UUID NOT NULL,
    cache_key VARCHAR(255) NOT NULL,
    cache_data JSONB NOT NULL,
    data_hash VARCHAR(64),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(dashboard_id, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_dashboard_cache_expires ON dashboard_cache(expires_at);
CREATE INDEX IF NOT EXISTS idx_dashboard_cache_dashboard ON dashboard_cache(dashboard_id);

-- 7. 数据管道缓存表
-- ============================================================
CREATE TABLE IF NOT EXISTS data_pipeline_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    chart_id UUID,
    query_hash VARCHAR(64) NOT NULL,
    pipeline_config JSONB DEFAULT '{}'::jsonb,
    result_data JSONB NOT NULL,
    row_count INTEGER DEFAULT 0,
    processing_time_ms INTEGER DEFAULT 0,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(chart_id, query_hash)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_cache_expires ON data_pipeline_cache(expires_at);

-- 8. 创建告警历史聚合函数
-- ============================================================
CREATE OR REPLACE FUNCTION aggregate_old_alert_events(cutoff_days INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
    affected_rows INTEGER := 0;
    summary_record RECORD;
    cutoff_date DATE;
BEGIN
    cutoff_date := CURRENT_DATE - cutoff_days;
    
    INSERT INTO alert_events_daily_summary (
        alert_rule_id, summary_date, total_triggers, avg_trigger_value,
        max_trigger_value, min_trigger_value, notification_sent, resolved_count
    )
    SELECT 
        alert_rule_id,
        DATE(triggered_at) as summary_date,
        COUNT(*) as total_triggers,
        AVG(trigger_value) as avg_trigger_value,
        MAX(trigger_value) as max_trigger_value,
        MIN(trigger_value) as min_trigger_value,
        COUNT(*) FILTER (WHERE notification_status = 'sent') as notification_sent,
        COUNT(*) FILTER (WHERE status = 'resolved') as resolved_count
    FROM alert_events
    WHERE triggered_at < cutoff_date::TIMESTAMP
    GROUP BY alert_rule_id, DATE(triggered_at)
    ON CONFLICT (alert_rule_id, summary_date) DO UPDATE SET
        total_triggers = EXCLUDED.total_triggers,
        avg_trigger_value = EXCLUDED.avg_trigger_value,
        max_trigger_value = EXCLUDED.max_trigger_value,
        min_trigger_value = EXCLUDED.min_trigger_value;
    
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    
    RETURN affected_rows;
END;
$$ LANGUAGE plpgsql;

-- 9. 物化视图刷新函数
-- ============================================================
CREATE OR REPLACE FUNCTION refresh_hourly_metrics(refresh_hours INTEGER DEFAULT 2)
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER := 0;
BEGIN
    INSERT INTO materialized_hourly_metrics (
        data_source_id, metric_name, hour_bucket,
        agg_min, agg_max, agg_avg, agg_sum, agg_count
    )
    SELECT 
        data_source_id,
        metric_name,
        DATE_TRUNC('hour', time_bucket) as hour_bucket,
        MIN(value) as agg_min,
        MAX(value) as agg_max,
        AVG(value) as agg_avg,
        SUM(value) as agg_sum,
        COUNT(*) as agg_count
    FROM (
        SELECT 
            data_source_id,
            metric_field as metric_name,
            created_at as time_bucket,
            1 as value
        FROM charts
        WHERE created_at > NOW() - (refresh_hours || ' hours')::INTERVAL
    ) raw
    GROUP BY data_source_id, metric_name, DATE_TRUNC('hour', time_bucket)
    ON CONFLICT (data_source_id, metric_name, hour_bucket) DO UPDATE SET
        agg_min = EXCLUDED.agg_min,
        agg_max = EXCLUDED.agg_max,
        agg_avg = EXCLUDED.agg_avg,
        agg_sum = EXCLUDED.agg_sum,
        agg_count = EXCLUDED.agg_count;
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql;

-- 10. 新增配置参数表（用于动态配置）
-- ============================================================
CREATE TABLE IF NOT EXISTS system_config (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    config_key VARCHAR(100) UNIQUE NOT NULL,
    config_value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_system_config_key ON system_config(config_key);

-- 插入默认性能配置
INSERT INTO system_config (config_key, config_value, description) VALUES
('alert.engine', '{"p0_interval": 30, "p1_interval": 120, "p2_interval": 300, "batch_size": 50, "max_concurrent": 10}', '告警引擎调度参数')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO system_config (config_key, config_value, description) VALUES
('query.optimization', '{"max_datapoints": 10000, "target_datapoints": 1000, "lttb_enabled": true, "cache_ttl": 900}', '查询优化参数')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO system_config (config_key, config_value, description) VALUES
('websocket', '{"visible_interval": 10000, "hidden_interval": 20000, "inactive_timeout": 60000, "batch_size": 100, "compression": "msgpack"}', 'WebSocket推送参数')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO system_config (config_key, config_value, description) VALUES
('dashboard.loading', '{"lazy_load_delay": 200, "max_concurrent_requests": 6, "snapshot_ttl_multiplier": 2.0, "prefetch_distance": 2}', '看板加载优化参数')
ON CONFLICT (config_key) DO NOTHING;

-- 11. 优化已有表的索引
-- ============================================================

-- charts表添加组合索引
CREATE INDEX IF NOT EXISTS idx_charts_dashboard_position ON charts(dashboard_id, "layout");
CREATE INDEX IF NOT EXISTS idx_charts_updated ON charts(updated_at);

-- dashboards表
CREATE INDEX IF NOT EXISTS idx_dashboards_created ON dashboards(created_at);
CREATE INDEX IF NOT EXISTS idx_dashboards_user ON dashboards(created_by, is_public);

-- data_sources表
CREATE INDEX IF NOT EXISTS idx_datasources_type ON data_sources(type);

-- alert_rules复合索引
CREATE INDEX IF NOT EXISTS idx_alert_rules_data_interval ON alert_rules(data_source_id, is_enabled, evaluation_interval);

COMMIT;
