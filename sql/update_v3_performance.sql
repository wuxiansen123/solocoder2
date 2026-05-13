-- =============================================
-- 团队协作看板平台 - 性能优化脚本 v3.0
-- 复合索引、查询优化
-- =============================================

-- =============================================
-- 1. cards 表复合索引优化
-- =============================================
-- 看板卡片查询最常用的过滤条件
-- board_id + column_id + position 用于看板布局渲染
-- board_id + updated_at 用于增量同步和排序
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cards_board_column_position 
ON cards(board_id, column_id, position);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cards_board_updated_at 
ON cards(board_id, updated_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cards_board_priority 
ON cards(board_id, priority);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cards_board_assignee 
ON cards(board_id, assignee_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_cards_board_due_date 
ON cards(board_id, due_date);

-- =============================================
-- 2. audit_logs 表复合索引优化
-- =============================================
-- 按操作人和时间范围查询审计日志
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_actor_created_at 
ON audit_logs(actor_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_target_created_at 
ON audit_logs(target_type, target_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_board_created_at 
ON audit_logs(board_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_action_created_at 
ON audit_logs(action, created_at DESC);

-- =============================================
-- 3. comments 表复合索引优化
-- =============================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_comments_card_created_at 
ON comments(card_id, created_at DESC);

-- =============================================
-- 4. attachments 表复合索引优化
-- =============================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_attachments_card 
ON attachments(card_id);

-- =============================================
-- 5. card_tags 表复合索引优化
-- =============================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_card_tags_card 
ON card_tags(card_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_card_tags_tag 
ON card_tags(tag_id);

-- =============================================
-- 6. automation_rules 表复合索引优化
-- =============================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_automation_rules_board_trigger 
ON automation_rules(board_id, trigger_type, is_enabled) 
WHERE board_id IS NOT NULL AND is_enabled = TRUE;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_automation_rules_team_trigger 
ON automation_rules(team_id, trigger_type, is_enabled) 
WHERE team_id IS NOT NULL AND is_enabled = TRUE;

-- =============================================
-- 7. 优化卡片列表查询的统计视图
-- =============================================
-- 创建统计信息视图，避免N+1查询
CREATE OR REPLACE VIEW card_stats AS
SELECT 
    c.id AS card_id,
    (SELECT COUNT(*) FROM comments cm WHERE cm.card_id = c.id) AS comment_count,
    (SELECT COUNT(*) FROM attachments a WHERE a.card_id = c.id) AS attachment_count,
    (SELECT COUNT(*) FROM card_tags ct WHERE ct.card_id = c.id) AS tag_count
FROM cards c;

-- =============================================
-- 8. 性能分析相关函数
-- =============================================
CREATE OR REPLACE FUNCTION analyze_board_performance(p_board_id UUID)
RETURNS TABLE (
    stat_name TEXT,
    stat_value BIGINT,
    description TEXT
) AS $$
BEGIN
    RETURN QUERY SELECT 'total_cards'::TEXT, COUNT(*)::BIGINT, '看板总卡片数'::TEXT FROM cards WHERE board_id = p_board_id;
    RETURN QUERY SELECT 'total_comments'::TEXT, COUNT(*)::BIGINT, '看板总评论数'::TEXT 
        FROM comments c JOIN cards ca ON c.card_id = ca.id WHERE ca.board_id = p_board_id;
    RETURN QUERY SELECT 'total_attachments'::TEXT, COUNT(*)::BIGINT, '看板总附件数'::TEXT 
        FROM attachments a JOIN cards ca ON a.card_id = ca.id WHERE ca.board_id = p_board_id;
    RETURN QUERY SELECT 'cards_per_column'::TEXT, NULL::BIGINT, '每列平均卡片数'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- =============================================
-- 9. 表分析和统计更新
-- =============================================
ANALYZE cards;
ANALYZE comments;
ANALYZE attachments;
ANALYZE audit_logs;
ANALYZE automation_rules;
ANALYZE card_tags;
