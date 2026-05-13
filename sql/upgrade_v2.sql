-- =============================================
-- 在线表单构建平台 - 高级功能扩展脚本
-- 数据库: PostgreSQL 14
-- =============================================

-- =============================================
-- 1. 扩展现有表
-- =============================================

-- 扩展表单表：添加审批、通知、Webhook、定时导出配置
ALTER TABLE forms ADD COLUMN IF NOT EXISTS approval_config JSONB DEFAULT '{}';
ALTER TABLE forms ADD COLUMN IF NOT EXISTS notification_config JSONB DEFAULT '{}';
ALTER TABLE forms ADD COLUMN IF NOT EXISTS webhooks JSONB DEFAULT '[]';
ALTER TABLE forms ADD COLUMN IF NOT EXISTS scheduled_exports JSONB DEFAULT '[]';
ALTER TABLE forms ADD COLUMN IF NOT EXISTS sections JSONB DEFAULT '[]';

-- 扩展表单版本表
ALTER TABLE form_versions ADD COLUMN IF NOT EXISTS sections JSONB DEFAULT '[]';
ALTER TABLE form_versions ADD COLUMN IF NOT EXISTS approval_config JSONB DEFAULT '{}';
ALTER TABLE form_versions ADD COLUMN IF NOT EXISTS notification_config JSONB DEFAULT '{}';

-- 扩展提交记录表：添加审批状态
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'approved' 
    CHECK (approval_status IN ('draft', 'pending_approval', 'approved', 'rejected'));
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS current_approval_level INT DEFAULT 0;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS reject_reason TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS approval_data JSONB DEFAULT '{}';

CREATE INDEX idx_submissions_approval_status ON submissions(approval_status);
CREATE INDEX idx_submissions_approval_level ON submissions(form_id, current_approval_level);

-- 扩展上传文件表：添加更多元信息
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS form_id UUID REFERENCES forms(id) ON DELETE CASCADE;
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS uploader_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS file_extension VARCHAR(20);
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS width INT;
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS height INT;
ALTER TABLE uploaded_files ADD COLUMN IF NOT EXISTS thumbnail_url VARCHAR(500);

CREATE INDEX idx_uploaded_files_form_id ON uploaded_files(form_id);
CREATE INDEX idx_uploaded_files_form_field ON uploaded_files(form_id, field_id);
CREATE INDEX idx_uploaded_files_created_at ON uploaded_files(created_at DESC);

-- =============================================
-- 2. 审批流程表
-- =============================================
CREATE TABLE IF NOT EXISTS approval_flows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
    version_number INT NOT NULL DEFAULT 1,
    name VARCHAR(200),
    description TEXT,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(form_id, version_number)
);

CREATE INDEX idx_approval_flows_form_id ON approval_flows(form_id);
CREATE INDEX idx_approval_flows_version ON approval_flows(form_id, version_number);

-- =============================================
-- 3. 审批节点表
-- =============================================
CREATE TABLE IF NOT EXISTS approval_nodes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    flow_id UUID NOT NULL REFERENCES approval_flows(id) ON DELETE CASCADE,
    level INT NOT NULL DEFAULT 1,
    node_type VARCHAR(20) NOT NULL DEFAULT 'approver' 
        CHECK (node_type IN ('approver', 'cc', 'condition')),
    approver_type VARCHAR(20) CHECK (approver_type IN ('user', 'role', 'creator')),
    approver_id UUID REFERENCES users(id) ON DELETE SET NULL,
    approver_role VARCHAR(20),
    timeout_hours INT DEFAULT 72,
    timeout_action VARCHAR(20) DEFAULT 'auto_pass' 
        CHECK (timeout_action IN ('auto_pass', 'auto_reject', 'notify')),
    conditions JSONB DEFAULT '{}',
    config JSONB DEFAULT '{}',
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_approval_nodes_flow_id ON approval_nodes(flow_id);
CREATE INDEX idx_approval_nodes_level ON approval_nodes(flow_id, level);
CREATE INDEX idx_approval_nodes_position ON approval_nodes(flow_id, position);

-- =============================================
-- 4. 审批记录表
-- =============================================
CREATE TABLE IF NOT EXISTS approval_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    node_id UUID REFERENCES approval_nodes(id) ON DELETE SET NULL,
    approver_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(20) NOT NULL 
        CHECK (action IN ('submit', 'approve', 'reject', 'transfer', 'resubmit', 'timeout', 'auto_approve', 'auto_reject')),
    level INT NOT NULL DEFAULT 1,
    comment TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_approval_logs_submission_id ON approval_logs(submission_id);
CREATE INDEX idx_approval_logs_submission_action ON approval_logs(submission_id, action);
CREATE INDEX idx_approval_logs_approver ON approval_logs(approver_id);
CREATE INDEX idx_approval_logs_created_at ON approval_logs(created_at DESC);

-- =============================================
-- 5. Webhook日志表
-- =============================================
CREATE TABLE IF NOT EXISTS webhook_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
    webhook_index INT NOT NULL DEFAULT 0,
    event_type VARCHAR(50) NOT NULL,
    submission_id UUID REFERENCES submissions(id) ON DELETE CASCADE,
    url VARCHAR(500) NOT NULL,
    request_headers JSONB DEFAULT '{}',
    request_body JSONB DEFAULT '{}',
    response_status INT,
    response_body TEXT,
    response_time_ms INT,
    retry_count INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' 
        CHECK (status IN ('pending', 'success', 'failed', 'retrying')),
    error_message TEXT,
    last_attempt_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_webhook_logs_form_id ON webhook_logs(form_id);
CREATE INDEX idx_webhook_logs_submission ON webhook_logs(submission_id);
CREATE INDEX idx_webhook_logs_status ON webhook_logs(status);
CREATE INDEX idx_webhook_logs_event ON webhook_logs(form_id, event_type);
CREATE INDEX idx_webhook_logs_created_at ON webhook_logs(created_at DESC);

-- =============================================
-- 6. 定时导出任务表
-- =============================================
CREATE TABLE IF NOT EXISTS scheduled_exports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    export_type VARCHAR(20) NOT NULL DEFAULT 'csv' 
        CHECK (export_type IN ('csv', 'excel')),
    frequency VARCHAR(20) NOT NULL 
        CHECK (frequency IN ('daily', 'weekly', 'monthly', 'custom')),
    schedule_config JSONB DEFAULT '{}',
    destination_type VARCHAR(20) NOT NULL 
        CHECK (destination_type IN ('email', 'ftp', 'sftp', 'api')),
    destination_config JSONB DEFAULT '{}',
    filters JSONB DEFAULT '{}',
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_scheduled_exports_form_id ON scheduled_exports(form_id);
CREATE INDEX idx_scheduled_exports_next_run ON scheduled_exports(next_run_at);
CREATE INDEX idx_scheduled_exports_enabled ON scheduled_exports(is_enabled);

-- =============================================
-- 7. 定时导出执行日志表
-- =============================================
CREATE TABLE IF NOT EXISTS scheduled_export_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    export_id UUID NOT NULL REFERENCES scheduled_exports(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL 
        CHECK (status IN ('success', 'failed', 'running')),
    record_count INT DEFAULT 0,
    file_url VARCHAR(500),
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_scheduled_export_logs_export_id ON scheduled_export_logs(export_id);
CREATE INDEX idx_scheduled_export_logs_status ON scheduled_export_logs(status);
CREATE INDEX idx_scheduled_export_logs_created_at ON scheduled_export_logs(created_at DESC);

-- =============================================
-- 8. API Token表
-- =============================================
CREATE TABLE IF NOT EXISTS api_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    token_hash VARCHAR(255) NOT NULL,
    token_prefix VARCHAR(10),
    permissions JSONB DEFAULT '{}',
    expires_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_api_tokens_team_id ON api_tokens(team_id);
CREATE INDEX idx_api_tokens_user_id ON api_tokens(user_id);
CREATE INDEX idx_api_tokens_token_hash ON api_tokens(token_hash);
CREATE INDEX idx_api_tokens_active ON api_tokens(is_active);
CREATE INDEX idx_api_tokens_expires ON api_tokens(expires_at);

-- =============================================
-- 9. 站内通知表
-- =============================================
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(500) NOT NULL,
    content TEXT,
    metadata JSONB DEFAULT '{}',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    related_type VARCHAR(50),
    related_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_created_at ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_related ON notifications(related_type, related_id);

-- =============================================
-- 10. 邮件发送日志表
-- =============================================
CREATE TABLE IF NOT EXISTS email_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID REFERENCES forms(id) ON DELETE SET NULL,
    submission_id UUID REFERENCES submissions(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(500) NOT NULL,
    template_type VARCHAR(50),
    status VARCHAR(20) NOT NULL 
        CHECK (status IN ('sent', 'failed', 'queued', 'retrying')),
    retry_count INT NOT NULL DEFAULT 0,
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_email_logs_form_id ON email_logs(form_id);
CREATE INDEX idx_email_logs_submission ON email_logs(submission_id);
CREATE INDEX idx_email_logs_user ON email_logs(user_id);
CREATE INDEX idx_email_logs_status ON email_logs(status);
CREATE INDEX idx_email_logs_recipient ON email_logs(recipient_email);
CREATE INDEX idx_email_logs_created_at ON email_logs(created_at DESC);

-- =============================================
-- 11. 数据导入记录表
-- =============================================
CREATE TABLE IF NOT EXISTS import_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name VARCHAR(500),
    file_url VARCHAR(500),
    total_count INT NOT NULL DEFAULT 0,
    success_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL 
        CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    field_mapping JSONB DEFAULT '{}',
    error_details JSONB DEFAULT '[]',
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_import_records_form_id ON import_records(form_id);
CREATE INDEX idx_import_records_user_id ON import_records(user_id);
CREATE INDEX idx_import_records_status ON import_records(status);
CREATE INDEX idx_import_records_created_at ON import_records(created_at DESC);

-- =============================================
-- 12. 触发更新 updated_at 字段的触发器
-- =============================================
CREATE TRIGGER update_approval_flows_updated_at BEFORE UPDATE ON approval_flows
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scheduled_exports_updated_at BEFORE UPDATE ON scheduled_exports
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
