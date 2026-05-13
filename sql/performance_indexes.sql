-- 性能优化：复合索引创建脚本
-- 针对submissions表的常见查询场景创建索引

-- 1. 基础复合索引：表单ID + 创建时间 + 状态
-- 用于：列表查询、分页查询、按时间范围查询
CREATE INDEX IF NOT EXISTS idx_submissions_form_created_status 
ON submissions (form_id, created_at DESC, status);

-- 2. 游标分页索引：表单ID + 创建时间 + 提交ID
-- 用于：基于游标的深度分页，避免offset/limit的性能问题
CREATE INDEX IF NOT EXISTS idx_submissions_form_created_id 
ON submissions (form_id, created_at DESC, id);

-- 3. 邮箱搜索表达式索引
-- 用于：按邮件字段搜索提交数据
CREATE INDEX IF NOT EXISTS idx_submissions_form_field_email 
ON submissions (form_id, (field_values->>'email'));

-- 4. 表单ID + 审批状态索引
-- 用于：审批工作流查询待审批、已通过、已驳回的提交
CREATE INDEX IF NOT EXISTS idx_submissions_form_approval_status 
ON submissions (form_id, approval_status, created_at DESC);

-- 5. 表单ID + 提交者用户ID索引
-- 用于：查询特定用户的提交记录
CREATE INDEX IF NOT EXISTS idx_submissions_form_user 
ON submissions (form_id, created_by, created_at DESC);

-- 6. 提交数据JSONB字段的GIN索引
-- 用于：复杂的JSON字段查询和搜索
CREATE INDEX IF NOT EXISTS idx_submissions_field_values_gin 
ON submissions USING GIN (field_values jsonb_path_ops);

-- 7. 上传文件表索引
-- 用于：文件管理后台的文件查询
CREATE INDEX IF NOT EXISTS idx_uploaded_files_form_created 
ON uploaded_files (form_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_submission 
ON uploaded_files (submission_id);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_type 
ON uploaded_files (mime_type);

-- 8. 审批日志表索引
CREATE INDEX IF NOT EXISTS idx_approval_logs_submission 
ON approval_logs (submission_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_approval_logs_operator 
ON approval_logs (operator_id, created_at DESC);

-- 9. Webhook日志表索引
CREATE INDEX IF NOT EXISTS idx_webhook_logs_form_event 
ON webhook_logs (form_id, event_type, created_at DESC);

-- 10. 通知表索引
CREATE INDEX IF NOT EXISTS idx_notifications_user_read 
ON notifications (user_id, is_read, created_at DESC);

-- 11. API Token索引
CREATE INDEX IF NOT EXISTS idx_api_tokens_form 
ON api_tokens (form_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_api_tokens_token_hash 
ON api_tokens (token_hash);

-- 12. 定时导出索引
CREATE INDEX IF NOT EXISTS idx_scheduled_exports_form 
ON scheduled_exports (form_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_scheduled_exports_active 
ON scheduled_exports (is_active, last_run_at);

-- 13. 导入记录索引
CREATE INDEX IF NOT EXISTS idx_import_records_form 
ON import_records (form_id, created_at DESC);

-- 14. 表单版本索引（用于版本管理）
CREATE INDEX IF NOT EXISTS idx_form_versions_form_created 
ON form_versions (form_id, created_at DESC);

-- 15. 表单表基础索引
CREATE INDEX IF NOT EXISTS idx_forms_team_status 
ON forms (team_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_forms_creator 
ON forms (created_by, created_at DESC);

-- 16. 分析现有表的索引使用情况
-- 执行后可查看索引使用效率
ANALYZE submissions;
ANALYZE forms;
ANALYZE uploaded_files;
ANALYZE approval_logs;
ANALYZE webhook_logs;
ANALYZE notifications;

-- 17. 复合索引使用示例：
-- 查询指定表单最近的待审批提交：
-- SELECT * FROM submissions 
-- WHERE form_id = :formId AND approval_status = 'pending_approval' 
-- ORDER BY created_at DESC LIMIT :limit;
-- 使用：idx_submissions_form_approval_status

-- 游标分页查询示例：
-- SELECT * FROM submissions 
-- WHERE form_id = :formId 
--   AND (created_at < :cursorDate OR (created_at = :cursorDate AND id < :cursorId))
-- ORDER BY created_at DESC, id DESC 
-- LIMIT :limit;
-- 使用：idx_submissions_form_created_id

-- 邮箱搜索示例：
-- SELECT * FROM submissions 
-- WHERE form_id = :formId 
--   AND field_values->>'email' LIKE :searchPattern
-- ORDER BY created_at DESC LIMIT :limit;
-- 使用：idx_submissions_form_field_email
