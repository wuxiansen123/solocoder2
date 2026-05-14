-- ============================================
-- 数据库性能优化索引方案
-- ============================================

-- 1. documents表覆盖索引
-- 用于文档树查询、文档列表、版本关联
CREATE INDEX IF NOT EXISTS idx_documents_team_deleted ON documents (team_id, is_deleted, parent_id);
CREATE INDEX IF NOT EXISTS idx_documents_team_deleted_updated ON documents (team_id, is_deleted, last_edited_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_title_tsvector ON documents USING gin (title);
CREATE INDEX IF NOT EXISTS idx_documents_created ON documents (created_at);

-- 2. doc_operations表覆盖索引
-- 用于版本回放、操作历史、统计
CREATE INDEX IF NOT EXISTS idx_operations_doc_version ON doc_operations (document_id, version);
CREATE INDEX IF NOT EXISTS idx_operations_doc_time ON doc_operations (document_id, created_at);
CREATE INDEX IF NOT EXISTS idx_operations_user_time ON doc_operations (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_operations_type ON doc_operations (operation_type);
CREATE INDEX IF NOT EXISTS idx_operations_team ON doc_operations (document_id, operation_type, created_at);

-- 3. document_comments表覆盖索引
-- 用于评论查询、段落锚点定位
CREATE INDEX IF NOT EXISTS idx_comments_doc_type ON document_comments (document_id, comment_type);
CREATE INDEX IF NOT EXISTS idx_comments_doc_resolved ON document_comments (document_id, is_resolved);
CREATE INDEX IF NOT EXISTS idx_comments_doc_block ON document_comments (document_id, anchor_block_id);
CREATE INDEX IF NOT EXISTS idx_comments_reply ON document_comments (parent_id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON document_comments (created_by);
CREATE INDEX IF NOT EXISTS idx_comments_mentions ON document_comments (document_id) 
  WHERE EXISTS (SELECT 1 FROM comment_mentions cm WHERE cm.comment_id = document_comments.id);

-- 4. notifications表覆盖索引
-- 用于通知列表、未读计数
CREATE INDEX IF NOT EXISTS idx_notifications_user_time ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_type ON notifications (user_id, notification_type, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_doc ON notifications (related_document_id, user_id);

-- 5. document_versions表复合索引
-- 用于版本列表、聚合任务
CREATE INDEX IF NOT EXISTS idx_versions_doc_time ON document_versions (document_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_versions_doc_created ON document_versions (document_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_versions_merged ON document_versions (is_merged, created_at);

-- 6. document_templates表索引
CREATE INDEX IF NOT EXISTS idx_templates_type ON document_templates (template_type, category);
CREATE INDEX IF NOT EXISTS idx_templates_team ON document_templates (team_id, created_at DESC);

-- 7. 外键索引优化（确保已存在）
CREATE INDEX IF NOT EXISTS idx_operations_user ON doc_operations (user_id);
CREATE INDEX IF NOT EXISTS idx_comments_reply_parent ON document_comments (parent_id);
CREATE INDEX IF NOT EXISTS idx_mentions_user ON comment_mentions (user_id);
CREATE INDEX IF NOT EXISTS idx_readstatus_user ON comment_read_status (user_id);

-- 8. 全文搜索索引（备用方案，当Elasticsearch不可用时）
CREATE INDEX IF NOT EXISTS idx_documents_content_gin ON documents USING gin (
  to_tsvector('simple', COALESCE(title, '')) || 
  to_tsvector('simple', COALESCE(content::text, ''))
);

-- 9. 统计查询优化索引
CREATE INDEX IF NOT EXISTS idx_operations_team_date ON doc_operations (document_id, created_at) 
  WHERE created_at >= NOW() - INTERVAL '30 days';

-- 10. 分析查询覆盖索引
CREATE INDEX IF NOT EXISTS idx_edits_team_weekly ON doc_operations (document_id, created_at) 
  WHERE created_at >= NOW() - INTERVAL '7 days';

-- 11. 文档分享索引
CREATE INDEX IF NOT EXISTS idx_shares_doc_active ON document_shares (document_id, is_active);
CREATE INDEX IF NOT EXISTS idx_shares_email ON document_shares (email);

-- 12. 团队成员索引
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members (user_id, team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_role ON team_members (team_id, role);
