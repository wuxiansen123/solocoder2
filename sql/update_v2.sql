-- =============================================
-- 团队协作看板平台 - 数据库更新脚本 v2.0
-- 新增: 工作流自动化、审计日志、全文检索增强
-- =============================================

-- 尝试加载中文分词扩展
CREATE EXTENSION IF NOT EXISTS zhparser;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- =============================================
-- 15. 自动化规则表
-- =============================================
CREATE TABLE IF NOT EXISTS automation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    board_id UUID REFERENCES boards(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    priority INT NOT NULL DEFAULT 50 CHECK (priority >= 1 AND priority <= 100),
    
    trigger_type VARCHAR(50) NOT NULL CHECK (
        trigger_type IN (
            'card_created',
            'card_moved',
            'card_due',
            'card_updated',
            'member_added'
        )
    ),
    trigger_config JSONB NOT NULL DEFAULT '{}',
    
    conditions JSONB NOT NULL DEFAULT '[]',
    
    actions JSONB NOT NULL DEFAULT '[]',
    
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,
    
    CHECK (
        (team_id IS NOT NULL AND board_id IS NULL) OR
        (team_id IS NULL AND board_id IS NOT NULL)
    )
);

CREATE INDEX idx_automation_rules_team_id ON automation_rules(team_id) WHERE team_id IS NOT NULL;
CREATE INDEX idx_automation_rules_board_id ON automation_rules(board_id) WHERE board_id IS NOT NULL;
CREATE INDEX idx_automation_rules_is_enabled ON automation_rules(is_enabled);
CREATE INDEX idx_automation_rules_priority ON automation_rules(priority);
CREATE INDEX idx_automation_rules_trigger_type ON automation_rules(trigger_type);

-- =============================================
-- 16. 规则执行日志表
-- =============================================
CREATE TABLE IF NOT EXISTS rule_execution_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id UUID NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
    trigger_event VARCHAR(50) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id UUID NOT NULL,
    matched_conditions JSONB,
    executed_actions JSONB,
    status VARCHAR(20) NOT NULL DEFAULT 'success' CHECK (
        status IN ('success', 'failed', 'partial', 'skipped')
    ),
    error_message TEXT,
    executed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    execution_time_ms INT
);

CREATE INDEX idx_rule_execution_logs_rule_id ON rule_execution_logs(rule_id);
CREATE INDEX idx_rule_execution_logs_target ON rule_execution_logs(target_type, target_id);
CREATE INDEX idx_rule_execution_logs_executed_at ON rule_execution_logs(executed_at);
CREATE INDEX idx_rule_execution_logs_status ON rule_execution_logs(status);

-- =============================================
-- 17. 审计日志表 (增强版)
-- =============================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_type VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (
        actor_type IN ('user', 'system', 'automation')
    ),
    
    action VARCHAR(50) NOT NULL CHECK (
        action IN (
            'card_created',
            'card_updated',
            'card_moved',
            'card_deleted',
            'board_created',
            'board_updated',
            'board_deleted',
            'team_created',
            'team_updated',
            'member_added',
            'member_removed',
            'member_role_updated',
            'rule_created',
            'rule_updated',
            'rule_deleted',
            'file_uploaded',
            'file_deleted',
            'comment_created',
            'comment_updated',
            'comment_deleted'
        )
    ),
    
    target_type VARCHAR(50) NOT NULL,
    target_id UUID,
    
    board_id UUID REFERENCES boards(id) ON DELETE SET NULL,
    team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    
    changes JSONB,
    metadata JSONB DEFAULT '{}',
    
    ip_address VARCHAR(45),
    user_agent TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_target ON audit_logs(target_type, target_id);
CREATE INDEX idx_audit_logs_board ON audit_logs(board_id);
CREATE INDEX idx_audit_logs_team ON audit_logs(team_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- =============================================
-- 搜索事件记录表 (用于搜索历史分析)
-- =============================================
CREATE TABLE IF NOT EXISTS search_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query VARCHAR(500) NOT NULL,
    board_id UUID REFERENCES boards(id) ON DELETE SET NULL,
    result_count INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_search_history_user ON search_history(user_id);
CREATE INDEX idx_search_history_created_at ON search_history(created_at);

-- =============================================
-- 更新全文检索触发器 - 支持中文
-- =============================================
CREATE OR REPLACE FUNCTION cards_search_vector_update() RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        to_tsvector('simple', COALESCE(NEW.title, '')) ||
        to_tsvector('simple', COALESCE(NEW.description, ''));
    RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS cards_search_vector_trigger ON cards;
CREATE TRIGGER cards_search_vector_trigger
    BEFORE INSERT OR UPDATE ON cards
    FOR EACH ROW EXECUTE FUNCTION cards_search_vector_update();

-- =============================================
-- 添加 ts_headline 辅助函数
-- =============================================
CREATE OR REPLACE FUNCTION get_search_highlight(
    text_content TEXT,
    search_query TEXT,
    max_fragments INT DEFAULT 2,
    max_words INT DEFAULT 30
) RETURNS TEXT AS $$
DECLARE
    result TEXT;
BEGIN
    IF text_content IS NULL OR search_query IS NULL OR search_query = '' THEN
        RETURN text_content;
    END IF;
    
    SELECT ts_headline(
        text_content,
        plainto_tsquery('simple', search_query),
        format(
            'StartSel=<mark>, StopSel=</mark>, MaxWords=%s, MinWords=5, HighlightAll=false, MaxFragments=%s, FragmentDelimiter=...',
            max_words,
            max_fragments
        )
    ) INTO result;
    
    RETURN result;
EXCEPTION
    WHEN OTHERS THEN
        RETURN text_content;
END;
$$ LANGUAGE plpgsql;

-- =============================================
-- 更新 updated_at 触发器
-- =============================================
CREATE TRIGGER update_automation_rules_updated_at 
    BEFORE UPDATE ON automation_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
