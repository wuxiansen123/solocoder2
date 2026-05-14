-- 实时业务监控数据看板平台 - 功能迭代升级脚本 v2.0
-- 新增：智能预警引擎、高级分析、报告订阅、模板市场

-- ==================== 告警规则与事件表 ====================

-- 告警规则表
CREATE TABLE IF NOT EXISTS alert_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    description TEXT,
    data_source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
    chart_id UUID REFERENCES charts(id) ON DELETE SET NULL,
    dashboard_id UUID REFERENCES dashboards(id) ON DELETE SET NULL,
    sql_query TEXT NOT NULL,
    variable_values JSONB DEFAULT '{}'::jsonb,
    metric_field VARCHAR(100) NOT NULL,
    comparison VARCHAR(20) NOT NULL CHECK (comparison IN (
        'gt', 'gte', 'lt', 'lte', 'eq', 'neq',
        'change_gt', 'change_lt', 'change_rate_gt', 'change_rate_lt'
    )),
    threshold_value NUMERIC NOT NULL,
    threshold_unit VARCHAR(20) NOT NULL DEFAULT 'absolute' CHECK (threshold_unit IN ('absolute', 'percentage')),
    evaluation_interval INTEGER NOT NULL DEFAULT 5,
    silence_period INTEGER NOT NULL DEFAULT 30,
    notification_channels JSONB DEFAULT '[]'::jsonb,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    last_triggered_at TIMESTAMPTZ,
    last_evaluated_at TIMESTAMPTZ,
    anomaly_detection BOOLEAN NOT NULL DEFAULT false,
    anomaly_window_size INTEGER DEFAULT 24,
    anomaly_sensitivity NUMERIC DEFAULT 2.0,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_alert_rules_data_source ON alert_rules(data_source_id);
CREATE INDEX IF NOT EXISTS idx_alert_rules_chart ON alert_rules(chart_id);
CREATE INDEX IF NOT EXISTS idx_alert_rules_dashboard ON alert_rules(dashboard_id);
CREATE INDEX IF NOT EXISTS idx_alert_rules_enabled ON alert_rules(is_enabled);
CREATE INDEX IF NOT EXISTS idx_alert_rules_created_by ON alert_rules(created_by);
CREATE INDEX IF NOT EXISTS idx_alert_rules_last_evaluated ON alert_rules(last_evaluated_at);

-- 告警事件表
CREATE TABLE IF NOT EXISTS alert_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    alert_rule_id UUID NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
    trigger_value NUMERIC NOT NULL,
    threshold_value NUMERIC NOT NULL,
    comparison VARCHAR(20) NOT NULL,
    metric_context JSONB DEFAULT '{}'::jsonb,
    dimension_values JSONB DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'firing' CHECK (status IN ('firing', 'resolved', 'acknowledged')),
    acknowledged_by UUID REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    notification_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (notification_status IN (
        'pending', 'sent', 'failed', 'partially_failed'
    )),
    notification_error TEXT,
    notification_attempts INTEGER DEFAULT 0,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_alert_events_rule ON alert_events(alert_rule_id);
CREATE INDEX IF NOT EXISTS idx_alert_events_status ON alert_events(status);
CREATE INDEX IF NOT EXISTS idx_alert_events_triggered ON alert_events(triggered_at);
CREATE INDEX IF NOT EXISTS idx_alert_events_notification ON alert_events(notification_status);

-- 通知渠道配置表
CREATE TABLE IF NOT EXISTS notification_channels (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN (
        'email', 'webhook', 'dingtalk', 'wechat_robot', 'slack', 'feishu'
    )),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notification_channels_type ON notification_channels(type);
CREATE INDEX IF NOT EXISTS idx_notification_channels_created_by ON notification_channels(created_by);

-- 告警聚合规则表
CREATE TABLE IF NOT EXISTS alert_aggregations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    dashboard_id UUID REFERENCES dashboards(id) ON DELETE CASCADE,
    aggregation_window INTEGER NOT NULL DEFAULT 5,
    group_by_fields JSONB DEFAULT '[]'::jsonb,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_alert_aggregations_dashboard ON alert_aggregations(dashboard_id);

-- ==================== 高级分析相关表 ====================

-- 图表面注表
CREATE TABLE IF NOT EXISTS chart_annotations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    chart_id UUID NOT NULL REFERENCES charts(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL DEFAULT 'annotation' CHECK (type IN ('event', 'annotation', 'milestone')),
    label VARCHAR(200) NOT NULL,
    description TEXT,
    annotation_time TIMESTAMPTZ NOT NULL,
    x_value VARCHAR(255),
    y_value NUMERIC,
    color VARCHAR(20) DEFAULT '#3b82f6',
    icon VARCHAR(50),
    is_public BOOLEAN NOT NULL DEFAULT false,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_chart_annotations_chart ON chart_annotations(chart_id);
CREATE INDEX IF NOT EXISTS idx_chart_annotations_time ON chart_annotations(annotation_time);
CREATE INDEX IF NOT EXISTS idx_chart_annotations_created_by ON chart_annotations(created_by);

-- 即席查询历史表
CREATE TABLE IF NOT EXISTS adhoc_query_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data_source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
    dashboard_id UUID REFERENCES dashboards(id) ON DELETE SET NULL,
    sql_query TEXT NOT NULL,
    result_preview JSONB DEFAULT '{}'::jsonb,
    execution_time_ms INTEGER,
    row_count INTEGER,
    is_saved BOOLEAN NOT NULL DEFAULT false,
    saved_name VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_adhoc_query_user ON adhoc_query_history(user_id);
CREATE INDEX IF NOT EXISTS idx_adhoc_query_data_source ON adhoc_query_history(data_source_id);
CREATE INDEX IF NOT EXISTS idx_adhoc_query_created ON adhoc_query_history(created_at);

-- ==================== 报告订阅与导出相关表 ====================

-- 报告订阅表
CREATE TABLE IF NOT EXISTS report_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
    chart_ids UUID[] DEFAULT '{}',
    cron_expression VARCHAR(100) NOT NULL,
    timezone VARCHAR(50) DEFAULT 'Asia/Shanghai',
    recipients TEXT[] NOT NULL DEFAULT '{}',
    report_type VARCHAR(20) NOT NULL DEFAULT 'pdf' CHECK (report_type IN ('pdf', 'png', 'html')),
    template_config JSONB DEFAULT '{}'::jsonb,
    cover_title VARCHAR(200),
    watermark_text VARCHAR(100),
    include_chart_titles BOOLEAN NOT NULL DEFAULT true,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    last_run_at TIMESTAMPTZ,
    last_run_status VARCHAR(20) DEFAULT 'pending' CHECK (last_run_status IN (
        'pending', 'success', 'failed', 'running'
    )),
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_report_subscriptions_dashboard ON report_subscriptions(dashboard_id);
CREATE INDEX IF NOT EXISTS idx_report_subscriptions_enabled ON report_subscriptions(is_enabled);
CREATE INDEX IF NOT EXISTS idx_report_subscriptions_created_by ON report_subscriptions(created_by);

-- 报告历史表
CREATE TABLE IF NOT EXISTS report_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID REFERENCES report_subscriptions(id) ON DELETE SET NULL,
    dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
    report_type VARCHAR(20) NOT NULL CHECK (report_type IN ('pdf', 'png', 'html')),
    file_path VARCHAR(500) NOT NULL,
    file_size INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN (
        'pending', 'generating', 'completed', 'failed', 'expired'
    )),
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days'),
    downloaded_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_report_history_subscription ON report_history(subscription_id);
CREATE INDEX IF NOT EXISTS idx_report_history_dashboard ON report_history(dashboard_id);
CREATE INDEX IF NOT EXISTS idx_report_history_expires ON report_history(expires_at);
CREATE INDEX IF NOT EXISTS idx_report_history_status ON report_history(status);

-- ==================== 看板模板市场相关表 ====================

-- 看板模板表
CREATE TABLE IF NOT EXISTS dashboard_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(50) DEFAULT 'general' CHECK (category IN (
        'business', 'operations', 'system', 'user_behavior', 'finance', 'marketing', 'sales', 'general'
    )),
    icon VARCHAR(100),
    preview_image_url VARCHAR(500),
    template_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    version VARCHAR(20) DEFAULT '1.0.0',
    is_preset BOOLEAN NOT NULL DEFAULT false,
    is_public BOOLEAN NOT NULL DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    rating NUMERIC(3, 2) DEFAULT 0.0,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dashboard_templates_category ON dashboard_templates(category);
CREATE INDEX IF NOT EXISTS idx_dashboard_templates_preset ON dashboard_templates(is_preset);
CREATE INDEX IF NOT EXISTS idx_dashboard_templates_public ON dashboard_templates(is_public);
CREATE INDEX IF NOT EXISTS idx_dashboard_templates_created_by ON dashboard_templates(created_by);

-- 从模板创建的看板关联表
CREATE TABLE IF NOT EXISTS dashboard_template_links (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES dashboard_templates(id) ON DELETE CASCADE,
    template_version VARCHAR(20) NOT NULL,
    sync_enabled BOOLEAN NOT NULL DEFAULT false,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(dashboard_id, template_id)
);

CREATE INDEX IF NOT EXISTS idx_dashboard_template_links_dashboard ON dashboard_template_links(dashboard_id);
CREATE INDEX IF NOT EXISTS idx_dashboard_template_links_template ON dashboard_template_links(template_id);

-- ==================== 新增触发器 ====================

CREATE TRIGGER update_alert_rules_updated_at
    BEFORE UPDATE ON alert_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_notification_channels_updated_at
    BEFORE UPDATE ON notification_channels
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_alert_aggregations_updated_at
    BEFORE UPDATE ON alert_aggregations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_chart_annotations_updated_at
    BEFORE UPDATE ON chart_annotations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_report_subscriptions_updated_at
    BEFORE UPDATE ON report_subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_dashboard_templates_updated_at
    BEFORE UPDATE ON dashboard_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ==================== 预置模板数据 ====================

-- 1. 业务指标总览模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000101',
    '业务指标总览',
    '包含订单量、收入、用户增长等核心业务指标的综合性看板',
    'business',
    'BarChart3',
    true,
    true,
    '{
        "title": "业务指标总览",
        "refreshInterval": 60000,
        "charts": [
            {"title": "今日订单数", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "今日收入", "chartType": "metric", "gridX": 3, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "新增用户", "chartType": "metric", "gridX": 6, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "订单趋势", "chartType": "line", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "收入构成", "chartType": "pie", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 2. 系统性能监控模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000102',
    '系统性能监控',
    'API响应时间、错误率、QPS等系统性能指标监控',
    'system',
    'Activity',
    true,
    true,
    '{
        "title": "系统性能监控",
        "refreshInterval": 30000,
        "charts": [
            {"title": "API平均响应时间", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "错误率", "chartType": "metric", "gridX": 4, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "QPS", "chartType": "metric", "gridX": 8, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "响应时间趋势", "chartType": "area", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "接口TOP10耗时", "chartType": "bar", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 3. 用户行为分析模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000103',
    '用户行为分析',
    'PV、UV、停留时长、转化率等用户行为指标分析',
    'user_behavior',
    'Users',
    true,
    true,
    '{
        "title": "用户行为分析",
        "refreshInterval": 60000,
        "charts": [
            {"title": "今日PV", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "今日UV", "chartType": "metric", "gridX": 3, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "平均停留时长", "chartType": "metric", "gridX": 6, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "转化率", "chartType": "metric", "gridX": 9, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "访问趋势", "chartType": "line", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "用户来源分布", "chartType": "pie", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 4. 运营数据总览模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000104',
    '运营数据总览',
    'GMV、客单价、复购率等运营核心指标监控',
    'operations',
    'TrendingUp',
    true,
    true,
    '{
        "title": "运营数据总览",
        "refreshInterval": 60000,
        "charts": [
            {"title": "GMV", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "客单价", "chartType": "metric", "gridX": 4, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "复购率", "chartType": "metric", "gridX": 8, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "GMV趋势", "chartType": "area", "gridX": 0, "gridY": 2, "gridW": 12, "gridH": 4},
            {"title": "商品销售排行", "chartType": "bar", "gridX": 0, "gridY": 6, "gridW": 6, "gridH": 4},
            {"title": "地区销售分布", "chartType": "pie", "gridX": 6, "gridY": 6, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 5. 财务报表模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000105',
    '财务报表',
    '收入、成本、利润、现金流等财务指标看板',
    'finance',
    'DollarSign',
    true,
    true,
    '{
        "title": "财务报表",
        "refreshInterval": 300000,
        "charts": [
            {"title": "本月收入", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "本月成本", "chartType": "metric", "gridX": 3, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "净利润", "chartType": "metric", "gridX": 6, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "利润率", "chartType": "metric", "gridX": 9, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "收支趋势", "chartType": "line", "gridX": 0, "gridY": 2, "gridW": 12, "gridH": 5}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 6. 营销效果模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000106',
    '营销效果监控',
    '渠道ROI、投放效果、转化漏斗等营销指标分析',
    'marketing',
    'Target',
    true,
    true,
    '{
        "title": "营销效果监控",
        "refreshInterval": 60000,
        "charts": [
            {"title": "总ROI", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "转化成本", "chartType": "metric", "gridX": 4, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "点击率", "chartType": "metric", "gridX": 8, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "渠道ROI对比", "chartType": "bar", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "转化漏斗", "chartType": "bar", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 7. 销售分析模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000107',
    '销售分析',
    '销售额、订单量、销售排行等销售数据看板',
    'sales',
    'ShoppingCart',
    true,
    true,
    '{
        "title": "销售分析",
        "refreshInterval": 60000,
        "charts": [
            {"title": "今日销售额", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "今日订单", "chartType": "metric", "gridX": 3, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "平均订单金额", "chartType": "metric", "gridX": 6, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "订单完成率", "chartType": "metric", "gridX": 9, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "销售趋势", "chartType": "area", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "销售团队排行", "chartType": "bar", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 8. 实时监控大屏模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000108',
    '实时监控大屏',
    '适用于大屏展示的实时业务监控看板',
    'operations',
    'Monitor',
    true,
    true,
    '{
        "title": "实时监控大屏",
        "refreshInterval": 10000,
        "charts": [
            {"title": "实时订单", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 4, "gridH": 3},
            {"title": "在线用户", "chartType": "metric", "gridX": 4, "gridY": 0, "gridW": 4, "gridH": 3},
            {"title": "实时交易额", "chartType": "metric", "gridX": 8, "gridY": 0, "gridW": 4, "gridH": 3},
            {"title": "订单实时趋势", "chartType": "line", "gridX": 0, "gridY": 3, "gridW": 8, "gridH": 5},
            {"title": "热门商品", "chartType": "bar", "gridX": 8, "gridY": 3, "gridW": 4, "gridH": 5}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 9. 服务器资源监控模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000109',
    '服务器资源监控',
    'CPU、内存、磁盘、网络等服务器资源使用率监控',
    'system',
    'Server',
    true,
    true,
    '{
        "title": "服务器资源监控",
        "refreshInterval": 30000,
        "charts": [
            {"title": "CPU使用率", "chartType": "metric", "gridX": 0, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "内存使用率", "chartType": "metric", "gridX": 3, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "磁盘使用率", "chartType": "metric", "gridX": 6, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "网络带宽", "chartType": "metric", "gridX": 9, "gridY": 0, "gridW": 3, "gridH": 2},
            {"title": "CPU趋势", "chartType": "area", "gridX": 0, "gridY": 2, "gridW": 6, "gridH": 4},
            {"title": "内存趋势", "chartType": "area", "gridX": 6, "gridY": 2, "gridW": 6, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;

-- 10. 综合仪表盘模板
INSERT INTO dashboard_templates (id, name, description, category, icon, is_preset, is_public, template_data, version)
VALUES (
    '00000000-0000-0000-0000-000000000110',
    '综合仪表盘',
    '包含业务、用户、系统多维度的综合监控看板',
    'general',
    'LayoutDashboard',
    true,
    true,
    '{
        "title": "综合仪表盘",
        "refreshInterval": 60000,
        "charts": [
            {"title": "核心指标趋势", "chartType": "line", "gridX": 0, "gridY": 0, "gridW": 8, "gridH": 4},
            {"title": "告警统计", "chartType": "metric", "gridX": 8, "gridY": 0, "gridW": 4, "gridH": 2},
            {"title": "系统健康度", "chartType": "metric", "gridX": 8, "gridY": 2, "gridW": 4, "gridH": 2},
            {"title": "热门数据", "chartType": "table", "gridX": 0, "gridY": 4, "gridW": 12, "gridH": 4}
        ]
    }',
    '1.0.0'
) ON CONFLICT (id) DO NOTHING;
