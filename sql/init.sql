CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    avatar VARCHAR(255),
    role VARCHAR(20) NOT NULL DEFAULT 'agent' CHECK (role IN ('admin', 'supervisor', 'agent', 'knowledge_admin')),
    is_active BOOLEAN DEFAULT true,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE team_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('leader', 'member')),
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(team_id, user_id)
);

CREATE TABLE agent_skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    skill_tag VARCHAR(50) NOT NULL,
    proficiency_level INTEGER DEFAULT 1 CHECK (proficiency_level BETWEEN 1 AND 5),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, skill_tag)
);

CREATE TABLE ticket_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    parent_id UUID REFERENCES ticket_categories(id) ON DELETE SET NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(20) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    customer_name VARCHAR(100),
    customer_email VARCHAR(100),
    customer_phone VARCHAR(30),
    customer_company VARCHAR(100),
    source_channel VARCHAR(20) NOT NULL DEFAULT 'email' CHECK (source_channel IN ('email', 'chat', 'phone', 'social', 'api')),
    category_id UUID REFERENCES ticket_categories(id),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(30) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'unassigned', 'in_progress', 'waiting_on_customer', 'resolved', 'closed')),
    assignee_id UUID REFERENCES users(id),
    collaborators JSONB DEFAULT '[]'::JSONB,
    tags JSONB DEFAULT '[]'::JSONB,
    related_ticket_id UUID REFERENCES tickets(id),
    first_response_time TIMESTAMP,
    resolution_time TIMESTAMP,
    satisfaction_score INTEGER CHECK (satisfaction_score BETWEEN 1 AND 5),
    satisfaction_comment TEXT,
    sla_status VARCHAR(20) DEFAULT 'within' CHECK (sla_status IN ('within', 'warning', 'breached')),
    sla_warning_sent BOOLEAN DEFAULT false,
    sla_breach_sent BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_tickets_assignee ON tickets(assignee_id);
CREATE INDEX idx_tickets_created ON tickets(created_at DESC);
CREATE INDEX idx_tickets_source ON tickets(source_channel);
CREATE INDEX idx_tickets_category ON tickets(category_id);
CREATE INDEX idx_tickets_sla ON tickets(sla_status);

CREATE TABLE ticket_activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    activity_type VARCHAR(30) NOT NULL CHECK (activity_type IN (
        'created', 'assigned', 'unassigned', 'note_added', 'reply_added',
        'status_changed', 'priority_changed', 'category_changed',
        'tag_added', 'tag_removed', 'satisfaction_received'
    )),
    actor_id UUID REFERENCES users(id),
    old_value TEXT,
    new_value TEXT,
    description TEXT,
    metadata JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ticket_activities_ticket ON ticket_activities(ticket_id, created_at DESC);

CREATE TABLE ticket_attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    activity_id UUID REFERENCES ticket_activities(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100),
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE ticket_sources (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    source_channel VARCHAR(20) NOT NULL,
    raw_message JSONB NOT NULL,
    message_id VARCHAR(255),
    thread_id VARCHAR(255),
    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_channel, message_id)
);

CREATE INDEX idx_ticket_sources_thread ON ticket_sources(thread_id);

CREATE TABLE assignment_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    conditions JSONB NOT NULL DEFAULT '[]'::JSONB,
    action JSONB NOT NULL,
    priority INTEGER DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE quick_reply_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    content TEXT NOT NULL,
    category_id UUID REFERENCES ticket_categories(id),
    created_by UUID REFERENCES users(id),
    is_public BOOLEAN DEFAULT true,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE knowledge_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    parent_id UUID REFERENCES knowledge_categories(id) ON DELETE SET NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE knowledge_articles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category_id UUID REFERENCES knowledge_categories(id),
    tags JSONB DEFAULT '[]'::JSONB,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    view_count INTEGER DEFAULT 0,
    helpful_count INTEGER DEFAULT 0,
    not_helpful_count INTEGER DEFAULT 0,
    author_id UUID REFERENCES users(id),
    search_vector TSVECTOR,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_knowledge_search ON knowledge_articles USING GIN(search_vector);
CREATE INDEX idx_knowledge_category ON knowledge_articles(category_id);
CREATE INDEX idx_knowledge_status ON knowledge_articles(status);

CREATE OR REPLACE FUNCTION knowledge_search_vector_update() RETURNS trigger AS $$
BEGIN
    NEW.search_vector := to_tsvector('simple', COALESCE(NEW.title, '') || ' ' || COALESCE(NEW.content, ''));
    RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_knowledge_search_vector_update
    BEFORE INSERT OR UPDATE ON knowledge_articles
    FOR EACH ROW EXECUTE FUNCTION knowledge_search_vector_update();

CREATE TABLE article_feedbacks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    article_id UUID REFERENCES knowledge_articles(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    is_helpful BOOLEAN NOT NULL,
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(article_id, user_id)
);

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
    notification_type VARCHAR(30) NOT NULL CHECK (notification_type IN (
        'ticket_assigned', 'ticket_unassigned', 'new_reply', 'sla_warning',
        'sla_breach', 'ticket_escalated', 'mention'
    )),
    title VARCHAR(255) NOT NULL,
    content TEXT,
    ticket_id UUID REFERENCES tickets(id),
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_notifications_recipient ON notifications(recipient_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications(recipient_id, is_read) WHERE is_read = false;

CREATE TABLE api_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE CASCADE,
    permissions JSONB DEFAULT '[]'::JSONB,
    last_used_at TIMESTAMP,
    expires_at TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sla_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    priority VARCHAR(20) UNIQUE NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    first_response_minutes INTEGER NOT NULL,
    resolution_minutes INTEGER NOT NULL,
    warning_threshold INTEGER DEFAULT 80,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO sla_policies (name, priority, first_response_minutes, resolution_minutes, warning_threshold) VALUES
('紧急工单SLA', 'urgent', 15, 240, 80),
('高优先级SLA', 'high', 30, 480, 80),
('中优先级SLA', 'medium', 120, 1440, 80),
('低优先级SLA', 'low', 240, 2880, 80);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_teams_updated_at BEFORE UPDATE ON teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_tickets_updated_at BEFORE UPDATE ON tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_assignment_rules_updated_at BEFORE UPDATE ON assignment_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_quick_reply_templates_updated_at BEFORE UPDATE ON quick_reply_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_knowledge_categories_updated_at BEFORE UPDATE ON knowledge_categories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_knowledge_articles_updated_at BEFORE UPDATE ON knowledge_articles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

INSERT INTO users (username, email, password_hash, full_name, role) VALUES
('admin', 'admin@example.com', '$2a$10$rBz88PQkG55u9fKz9d7XeeYwFqX7XZ9Y8X7W6V5U4T3S2R1Q0P9O8N7M6L5K4J3I2H1', '系统管理员', 'admin'),
('supervisor1', 'supervisor1@example.com', '$2a$10$rBz88PQkG55u9fKz9d7XeeYwFqX7XZ9Y8X7W6V5U4T3S2R1Q0P9O8N7M6L5K4J3I2H1', '客服主管张三', 'supervisor'),
('agent1', 'agent1@example.com', '$2a$10$rBz88PQkG55u9fKz9d7XeeYwFqX7XZ9Y8X7W6V5U4T3S2R1Q0P9O8N7M6L5K4J3I2H1', '客服李四', 'agent'),
('agent2', 'agent2@example.com', '$2a$10$rBz88PQkG55u9fKz9d7XeeYwFqX7XZ9Y8X7W6V5U4T3S2R1Q0P9O8N7M6L5K4J3I2H1', '客服王五', 'agent'),
('kadmin', 'kadmin@example.com', '$2a$10$rBz88PQkG55u9fKz9d7XeeYwFqX7XZ9Y8X7W6V5U4T3S2R1Q0P9O8N7M6L5K4J3I2H1', '知识库管理员', 'knowledge_admin');

INSERT INTO ticket_categories (name, parent_id, description, sort_order) VALUES
('技术支持', NULL, '技术相关问题', 1),
('账户问题', NULL, '账户相关问题', 2),
('账单问题', NULL, '账单支付相关问题', 3),
('功能建议', NULL, '产品功能建议', 4),
('软件安装', (SELECT id FROM ticket_categories WHERE name = '技术支持'), '软件安装配置问题', 1),
('网络问题', (SELECT id FROM ticket_categories WHERE name = '技术支持'), '网络连接问题', 2),
('登录问题', (SELECT id FROM ticket_categories WHERE name = '账户问题'), '账户登录问题', 1),
('密码重置', (SELECT id FROM ticket_categories WHERE name = '账户问题'), '密码重置相关', 2);

INSERT INTO knowledge_categories (name, parent_id, description, sort_order) VALUES
('入门指南', NULL, '新用户入门指南', 1),
('常见问题', NULL, '常见问题解答', 2),
('技术文档', NULL, '技术相关文档', 3),
('账户管理', (SELECT id FROM knowledge_categories WHERE name = '入门指南'), '账户管理相关', 1),
('系统登录', (SELECT id FROM knowledge_categories WHERE name = '常见问题'), '登录相关问题', 1);

INSERT INTO knowledge_articles (title, content, category_id, status, author_id) VALUES
('如何登录系统', '<h2>登录步骤</h2><p>1. 访问系统首页</p><p>2. 输入用户名和密码</p><p>3. 点击登录按钮</p>', (SELECT id FROM knowledge_categories WHERE name = '系统登录'), 'published', (SELECT id FROM users WHERE username = 'kadmin')),
('密码重置指南', '<h2>重置密码</h2><p>点击登录页面的"忘记密码"链接，按照提示操作即可重置密码。</p>', (SELECT id FROM knowledge_categories WHERE name = '账户管理'), 'published', (SELECT id FROM users WHERE username = 'kadmin'));

INSERT INTO agent_skills (user_id, skill_tag, proficiency_level) VALUES
((SELECT id FROM users WHERE username = 'agent1'), '技术支持', 4),
((SELECT id FROM users WHERE username = 'agent1'), '网络问题', 5),
((SELECT id FROM users WHERE username = 'agent2'), '账户问题', 4),
((SELECT id FROM users WHERE username = 'agent2'), '账单问题', 3);

INSERT INTO assignment_rules (name, conditions, action, priority) VALUES
('技术支持工单分配', '[{"field": "category_id", "operator": "equals", "value": "tech_support"}]', '{"type": "assign_to_user", "userId": null}', 10),
('紧急工单优先分配', '[{"field": "priority", "operator": "equals", "value": "urgent"}]', '{"type": "assign_to_team", "teamId": null}', 100);
