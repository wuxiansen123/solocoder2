-- 智能客服工单系统功能扩展SQL脚本

-- ========================================
-- Bug修复：工单分配死循环和重复分配
-- ========================================

-- 1.1 添加工单分配相关字段
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS last_assigned_at TIMESTAMP;
COMMENT ON COLUMN tickets.last_assigned_at IS '上次分配时间，用于防止频繁重新分配';

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS assign_count INTEGER DEFAULT 0;
COMMENT ON COLUMN tickets.assign_count IS '工单被分配的总次数，用于分配频次限制';

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS assign_failed BOOLEAN DEFAULT false;
COMMENT ON COLUMN tickets.assign_failed IS '自动分配是否失败，需要人工介入';

-- 1.2 创建分配通知表（用于通知主管分配失败的工单）
CREATE TABLE IF NOT EXISTS assignment_notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE NOT NULL,
    ticket_number VARCHAR(20) NOT NULL,
    reason TEXT NOT NULL,
    assignee_id UUID REFERENCES users(id) ON DELETE CASCADE,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_assignment_notifications_ticket ON assignment_notifications(ticket_id);
CREATE INDEX idx_assignment_notifications_assignee ON assignment_notifications(assignee_id);
CREATE INDEX idx_assignment_notifications_read ON assignment_notifications(is_read);

-- ========================================
-- Bug修复：知识库中文全文搜索支持
-- ========================================

-- 2.1 创建zhparser扩展（如果可用）
-- 注意：zhparser需要PostgreSQL编译时支持，Docker环境可能需要额外安装
-- 如果zhparser不可用，请使用应用层nodejieba分词方案
CREATE EXTENSION IF NOT EXISTS zhparser;

-- 2.2 创建中文全文搜索配置
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'zhparser') THEN
        -- zhparser可用，创建中文搜索配置
        CREATE TEXT SEARCH CONFIGURATION IF NOT EXISTS chinese (PARSER = zhparser);
        ALTER TEXT SEARCH CONFIGURATION chinese ADD MAPPING FOR n,v,a,i,e,l WITH simple;
        
        -- 2.3 添加search_vector字段到knowledge_articles表
        ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS search_vector tsvector;
        
        -- 2.4 创建更新search_vector的触发器函数
        CREATE OR REPLACE FUNCTION update_knowledge_search_vector() RETURNS trigger AS $$
        BEGIN
            NEW.search_vector := to_tsvector('chinese', COALESCE(NEW.title, '') || ' ' || COALESCE(NEW.content, ''));
            RETURN NEW;
        END
        $$ LANGUAGE plpgsql;
        
        -- 2.5 创建触发器
        DROP TRIGGER IF EXISTS trigger_knowledge_search_vector_update ON knowledge_articles;
        CREATE TRIGGER trigger_knowledge_search_vector_update
            BEFORE INSERT OR UPDATE OF title, content ON knowledge_articles
            FOR EACH ROW EXECUTE FUNCTION update_knowledge_search_vector();
        
        -- 2.6 为现有数据生成search_vector
        UPDATE knowledge_articles SET search_vector = to_tsvector('chinese', COALESCE(title, '') || ' ' || COALESCE(content, ''));
        
        -- 2.7 创建GIN索引
        CREATE INDEX IF NOT EXISTS idx_knowledge_search_vector ON knowledge_articles USING GIN(search_vector);
        
        RAISE NOTICE '中文全文搜索配置已启用（使用zhparser）';
    ELSE
        -- zhparser不可用，创建占位符字段，使用应用层分词方案
        ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS search_keywords TEXT[] DEFAULT '{}'::TEXT[];
        COMMENT ON COLUMN knowledge_articles.search_keywords IS '应用层分词提取的关键词，用于ILIKE搜索';
        
        CREATE INDEX IF NOT EXISTS idx_knowledge_keywords_gin ON knowledge_articles USING GIN(search_keywords);
        
        RAISE NOTICE 'zhparser扩展不可用，将使用应用层nodejieba分词方案';
    END IF;
END $$;

-- ========================================
-- 原有功能扩展
-- ========================================

-- 3. 修改现有表，添加质量分数字段
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS quality_score INTEGER DEFAULT 0 CHECK (quality_score BETWEEN 0 AND 4);
COMMENT ON COLUMN tickets.quality_score IS '工单质量评分，0-4分';

-- 2. 创建自动化规则表
CREATE TABLE IF NOT EXISTS automation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    trigger_point VARCHAR(50) NOT NULL CHECK (trigger_point IN (
        'on_ticket_created', 'on_status_changed', 'on_priority_changed',
        'on_customer_reply', 'on_sla_breach', 'on_assigned'
    )),
    condition_groups JSONB NOT NULL DEFAULT '[]'::JSONB,
    actions JSONB NOT NULL DEFAULT '[]'::JSONB,
    priority INTEGER DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_automation_rules_trigger ON automation_rules(trigger_point);
CREATE INDEX idx_automation_rules_enabled ON automation_rules(is_enabled);

-- 3. 创建规则执行日志表
CREATE TABLE IF NOT EXISTS rule_execution_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id UUID REFERENCES automation_rules(id) ON DELETE SET NULL,
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    trigger_point VARCHAR(50) NOT NULL,
    condition_match_result BOOLEAN NOT NULL,
    action_results JSONB NOT NULL DEFAULT '[]'::JSONB,
    error_message TEXT,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_rule_logs_rule ON rule_execution_logs(rule_id);
CREATE INDEX idx_rule_logs_ticket ON rule_execution_logs(ticket_id, executed_at DESC);
CREATE INDEX idx_rule_logs_trigger ON rule_execution_logs(trigger_point);

-- 4. 创建TF-IDF向量表（用于智能推荐）
CREATE TABLE IF NOT EXISTS tfidf_vectors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE UNIQUE,
    vector JSONB NOT NULL,
    vector_version INTEGER DEFAULT 1,
    calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tfidf_ticket ON tfidf_vectors(ticket_id);

-- 5. 创建回复推荐表
CREATE TABLE IF NOT EXISTS reply_recommendations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    target_ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    content_summary VARCHAR(500) NOT NULL,
    similarity_score DECIMAL(5,4) NOT NULL,
    status VARCHAR(20) DEFAULT 'suggested' CHECK (status IN ('suggested', 'accepted', 'rejected')),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_recommendations_target ON reply_recommendations(target_ticket_id);
CREATE INDEX idx_recommendations_similarity ON reply_recommendations(similarity_score DESC);
CREATE INDEX idx_recommendations_status ON reply_recommendations(status);

-- 6. 创建客户标签规则表
CREATE TABLE IF NOT EXISTS customer_tag_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    tag_name VARCHAR(50) NOT NULL UNIQUE,
    tag_color VARCHAR(20) DEFAULT '#1890ff',
    description TEXT,
    condition_json JSONB NOT NULL,
    is_enabled BOOLEAN DEFAULT true,
    priority INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. 创建客户标签关联表
CREATE TABLE IF NOT EXISTS customer_tags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_email VARCHAR(100) NOT NULL,
    tag_name VARCHAR(50) NOT NULL REFERENCES customer_tag_rules(tag_name) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    UNIQUE(customer_email, tag_name)
);

CREATE INDEX idx_customer_tags_email ON customer_tags(customer_email);

-- 8. 创建客户用户表（用于客户门户）
CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(100),
    phone VARCHAR(30),
    company VARCHAR(100),
    avatar VARCHAR(255),
    is_verified BOOLEAN DEFAULT false,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_customers_email ON customers(email);

-- 9. 创建批量操作日志表
CREATE TABLE IF NOT EXISTS batch_operation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    operation_type VARCHAR(50) NOT NULL CHECK (operation_type IN (
        'update_status', 'assign', 'update_priority', 'add_tags', 'add_note', 'export'
    )),
    ticket_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
    params JSONB NOT NULL DEFAULT '{}'::JSONB,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    error_details JSONB,
    executed_by UUID REFERENCES users(id),
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_batch_operation_type ON batch_operation_logs(operation_type);
CREATE INDEX idx_batch_operation_executed ON batch_operation_logs(executed_at DESC);

-- 10. 插入客户标签规则预置数据
INSERT INTO customer_tag_rules (name, tag_name, tag_color, description, condition_json, priority) VALUES
('高频客户', '高频客户', '#faad14', '最近30天内提交超过3张工单', '{"type": "ticket_count", "days": 30, "threshold": 3}', 10),
('不满意客户', '不满意客户', '#f5222d', '最近30天内所有工单平均满意度低于3分', '{"type": "avg_satisfaction", "days": 30, "threshold": 3}', 20),
('VIP客户', 'VIP客户', '#722ed1', '累计消费金额超过10万元', '{"type": "total_spend", "threshold": 100000}', 30),
('新客户', '新客户', '#52c41a', '首次提交工单的客户', '{"type": "first_ticket"}', 5);

-- 11. 插入预置自动化规则示例
INSERT INTO automation_rules (name, description, trigger_point, condition_groups, actions, priority) VALUES
('紧急工单自动分配给主管', '当创建紧急优先级工单时自动分配给主管', 'on_ticket_created',
'[{"logic": "AND", "conditions": [{"field": "priority", "operator": "equals", "value": "urgent"}]}]',
'[{"action": "assign", "params": {"role": "supervisor"}}]', 100),

('SLA超时自动升级', 'SLA超时时自动升级工单优先级', 'on_sla_breach',
'[{"logic": "AND", "conditions": [{"field": "sla_status", "operator": "equals", "value": "breached"}]}]',
'[{"action": "update_field", "params": {"field": "priority", "value": "urgent"}}]', 90),

('新工单自动标记为待分配', '新创建的工单设置为待分配状态', 'on_ticket_created',
'[{"logic": "AND", "conditions": [{"field": "status", "operator": "equals", "value": "new"}]}]',
'[{"action": "update_field", "params": {"field": "status", "value": "unassigned"}}]', 50),

('技术支持工单自动打标签', '分类为技术支持的工单自动添加标签', 'on_ticket_created',
'[{"logic": "AND", "conditions": [{"field": "category_id", "operator": "not_equals", "value": null}]}]',
'[{"action": "update_field", "params": {"field": "tags", "value": ["技术支持"], "mode": "append"}}]', 30);

-- 12. 为现有tickets表添加必要的触发器
CREATE OR REPLACE FUNCTION check_automation_rules_on_create() RETURNS trigger AS $$
BEGIN
    -- 规则引擎将在应用层调用，此处仅做标记
    RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_ticket_created_check_rules
    AFTER INSERT ON tickets
    FOR EACH ROW EXECUTE FUNCTION check_automation_rules_on_create();

-- 13. 创建更新时间触发器
CREATE TRIGGER update_automation_rules_updated_at BEFORE UPDATE ON automation_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_customer_tag_rules_updated_at BEFORE UPDATE ON customer_tag_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_reply_recommendations_updated_at BEFORE UPDATE ON reply_recommendations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
