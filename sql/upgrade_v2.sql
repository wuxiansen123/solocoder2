-- 在线协作文档与知识管理平台 - 版本2升级脚本
-- 新增：版本历史增强、评论系统、模板系统、通知中心、数据分析

-- ============================================================
-- 1. 版本历史表扩展（从全量快照改为操作记录增量存储）
-- ============================================================

-- 新增操作类型枚举检查
ALTER TABLE operations ADD CONSTRAINT chk_operation_type CHECK (
    operation_type IN (
        'insert', 'delete', 'format', 'move_block', 'add_block', 
        'remove_block', 'revert', 'block_type_change'
    )
);

-- 为document_versions表添加版本摘要和操作引用
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS operations_count INTEGER DEFAULT 0;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS is_merged BOOLEAN DEFAULT false;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS start_operation_id UUID;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS end_operation_id UUID;

CREATE INDEX IF NOT EXISTS idx_document_versions_created_at ON document_versions(created_at);

-- ============================================================
-- 2. 评论系统
-- ============================================================

-- 评论类型枚举
CREATE TABLE IF NOT EXISTS document_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    
    -- 评论类型：document（文档级）、block（段落级锚定）
    comment_type VARCHAR(20) NOT NULL CHECK (comment_type IN ('document', 'block')),
    
    -- 段落级评论锚点信息
    block_id UUID,
    anchor_start_offset INTEGER,
    anchor_end_offset INTEGER,
    anchor_text TEXT,
    
    -- 回复关系（父评论ID）
    parent_id UUID REFERENCES document_comments(id) ON DELETE CASCADE,
    depth INTEGER NOT NULL DEFAULT 0 CHECK (depth <= 3),
    
    -- 评论内容
    content TEXT NOT NULL,
    content_html TEXT,
    
    -- 状态管理
    is_resolved BOOLEAN NOT NULL DEFAULT false,
    resolved_by UUID REFERENCES users(id),
    resolved_at TIMESTAMPTZ,
    
    -- 元数据
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_document_comments_document ON document_comments(document_id);
CREATE INDEX IF NOT EXISTS idx_document_comments_block ON document_comments(block_id);
CREATE INDEX IF NOT EXISTS idx_document_comments_parent ON document_comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_document_comments_created_by ON document_comments(created_by);
CREATE INDEX IF NOT EXISTS idx_document_comments_is_resolved ON document_comments(is_resolved);
CREATE INDEX IF NOT EXISTS idx_document_comments_created_at ON document_comments(created_at);

-- 评论已读记录表（跟踪用户是否已读评论）
CREATE TABLE IF NOT EXISTS comment_read_status (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comment_id UUID NOT NULL REFERENCES document_comments(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, comment_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_read_status_user ON comment_read_status(user_id);
CREATE INDEX IF NOT EXISTS idx_comment_read_status_comment ON comment_read_status(comment_id);

-- 评论@提及记录表
CREATE TABLE IF NOT EXISTS comment_mentions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    comment_id UUID NOT NULL REFERENCES document_comments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notified BOOLEAN NOT NULL DEFAULT false,
    notification_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_mentions_user ON comment_mentions(user_id);
CREATE INDEX IF NOT EXISTS idx_comment_mentions_comment ON comment_mentions(comment_id);

-- ============================================================
-- 3. 模板系统
-- ============================================================

-- 文档模板表
CREATE TABLE IF NOT EXISTS document_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- 模板类型：team（团队模板）、public（公开模板）
    template_type VARCHAR(20) NOT NULL CHECK (template_type IN ('team', 'public')),
    
    -- 团队模板关联团队
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    
    -- 模板基本信息
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(100),
    
    -- 模板内容（与documents表的content格式相同）
    content JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- 模板封面
    thumbnail_url VARCHAR(500),
    
    -- 来源文档（记录从哪个文档保存为模板）
    source_document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    
    -- 元数据
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_document_templates_type ON document_templates(template_type);
CREATE INDEX IF NOT EXISTS idx_document_templates_team ON document_templates(team_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_category ON document_templates(category);
CREATE INDEX IF NOT EXISTS idx_document_templates_created_by ON document_templates(created_by);

-- 模板使用统计（记录从模板创建的文档）
CREATE TABLE IF NOT EXISTS template_usages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_id UUID NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_template_usages_template ON template_usages(template_id);
CREATE INDEX IF NOT EXISTS idx_template_usages_document ON template_usages(document_id);
CREATE INDEX IF NOT EXISTS idx_template_usages_created_by ON template_usages(created_by);

-- ============================================================
-- 4. 通知中心
-- ============================================================

-- 通知类型枚举检查
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- 通知类型：mention、comment_reply、document_share、permission_change
    notification_type VARCHAR(50) NOT NULL CHECK (
        notification_type IN (
            'mention', 'comment_reply', 'document_share', 
            'permission_change', 'document_deleted', 'team_invite'
        )
    ),
    
    -- 接收用户
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- 关联实体ID
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    comment_id UUID REFERENCES document_comments(id) ON DELETE CASCADE,
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    
    -- 通知内容
    title VARCHAR(200) NOT NULL,
    content TEXT,
    data JSONB,
    
    -- 跳转目标
    action_url VARCHAR(500),
    
    -- 状态
    is_read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    
    -- 元数据
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);

-- ============================================================
-- 5. 操作历史增强（用于数据分析）
-- ============================================================

-- 扩展operations表添加额外分析字段
ALTER TABLE operations ADD COLUMN IF NOT EXISTS block_type VARCHAR(50);
ALTER TABLE operations ADD COLUMN IF NOT EXISTS client_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_operations_block_type ON operations(block_type);
CREATE INDEX IF NOT EXISTS idx_operations_client_id ON operations(client_id);

-- 用户编辑会话表（记录用户每次编辑会话）
CREATE TABLE IF NOT EXISTS edit_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    
    session_start TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    session_end TIMESTAMPTZ,
    operations_count INTEGER NOT NULL DEFAULT 0,
    characters_added INTEGER NOT NULL DEFAULT 0,
    characters_deleted INTEGER NOT NULL DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_edit_sessions_user ON edit_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_edit_sessions_document ON edit_sessions(document_id);
CREATE INDEX IF NOT EXISTS idx_edit_sessions_team ON edit_sessions(team_id);
CREATE INDEX IF NOT EXISTS idx_edit_sessions_start ON edit_sessions(session_start);

-- ============================================================
-- 6. 触发器更新
-- ============================================================

-- 评论自动更新时间戳
CREATE TRIGGER update_document_comments_updated_at
    BEFORE UPDATE ON document_comments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_document_templates_updated_at
    BEFORE UPDATE ON document_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 7. 内置公开模板数据
-- ============================================================

-- 内置模板JSON定义
-- 这些模板在应用启动时会被插入

-- 模板1: 会议纪要模板
-- 模板2: 项目计划模板
-- 模板3: 周报模板
-- 模板4: 技术方案模板
-- 模板5: 需求文档模板
-- 模板6: 复盘报告模板
-- 模板7: OKR对齐模板
-- 模板8: 知识库首页模板
