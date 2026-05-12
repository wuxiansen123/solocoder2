-- =============================================
-- 企业级项目管理平台 - 工作流引擎与协作增强
-- 数据库扩展脚本
-- =============================================

-- =============================================
-- 1. 工作流配置表 (workflow_configs)
-- 存储自定义工作流配置，每个项目类型可以有自己的工作流
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    project_type VARCHAR(50) NOT NULL DEFAULT 'default',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(organization_id, project_type, name)
);

CREATE INDEX idx_workflow_configs_organization_id ON workflow_configs(organization_id);
CREATE INDEX idx_workflow_configs_project_type ON workflow_configs(project_type);
CREATE INDEX idx_workflow_configs_is_default ON workflow_configs(is_default);
CREATE INDEX idx_workflow_configs_is_active ON workflow_configs(is_active);

-- =============================================
-- 2. 工作流状态定义表 (workflow_states)
-- 定义工作流中的各个状态
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_states (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_config_id UUID NOT NULL REFERENCES workflow_configs(id) ON DELETE CASCADE,
    state_key VARCHAR(50) NOT NULL,
    state_name VARCHAR(100) NOT NULL,
    state_type VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (state_type IN ('start', 'normal', 'end', 'intermediate')),
    color VARCHAR(50) DEFAULT '#333333',
    icon VARCHAR(100),
    display_order INT NOT NULL DEFAULT 0,
    is_initial BOOLEAN NOT NULL DEFAULT FALSE,
    is_terminal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(workflow_config_id, state_key)
);

CREATE INDEX idx_workflow_states_workflow_config_id ON workflow_states(workflow_config_id);
CREATE INDEX idx_workflow_states_state_type ON workflow_states(state_type);

-- =============================================
-- 3. 工作流流转规则表 (workflow_transitions)
-- 定义状态之间的流转规则
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_transitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_config_id UUID NOT NULL REFERENCES workflow_configs(id) ON DELETE CASCADE,
    from_state_id UUID NOT NULL REFERENCES workflow_states(id) ON DELETE CASCADE,
    to_state_id UUID NOT NULL REFERENCES workflow_states(id) ON DELETE CASCADE,
    transition_name VARCHAR(200) NOT NULL,
    transition_key VARCHAR(100) NOT NULL,
    description TEXT,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(workflow_config_id, from_state_id, to_state_id)
);

CREATE INDEX idx_workflow_transitions_workflow_config_id ON workflow_transitions(workflow_config_id);
CREATE INDEX idx_workflow_transitions_from_state_id ON workflow_transitions(from_state_id);
CREATE INDEX idx_workflow_transitions_to_state_id ON workflow_transitions(to_state_id);

-- =============================================
-- 4. 工作流权限规则表 (workflow_permissions)
-- 定义谁可以执行特定的流转操作
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transition_id UUID NOT NULL REFERENCES workflow_transitions(id) ON DELETE CASCADE,
    permission_type VARCHAR(20) NOT NULL CHECK (permission_type IN ('role', 'user', 'field')),
    role VARCHAR(20),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    field_name VARCHAR(100),
    field_value VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_permissions_transition_id ON workflow_permissions(transition_id);
CREATE INDEX idx_workflow_permissions_permission_type ON workflow_permissions(permission_type);
CREATE INDEX idx_workflow_permissions_role ON workflow_permissions(role);
CREATE INDEX idx_workflow_permissions_user_id ON workflow_permissions(user_id);

-- =============================================
-- 5. 工作流流转条件表 (workflow_conditions)
-- 定义状态流转需要满足的条件
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_conditions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transition_id UUID NOT NULL REFERENCES workflow_transitions(id) ON DELETE CASCADE,
    condition_type VARCHAR(30) NOT NULL CHECK (condition_type IN (
        'all_subtasks_completed',
        'field_equals',
        'field_greater_than',
        'field_less_than',
        'custom_expression',
        'user_in_role',
        'dependency_completed'
    )),
    field_name VARCHAR(100),
    expected_value VARCHAR(500),
    expression TEXT,
    error_message TEXT,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_conditions_transition_id ON workflow_conditions(transition_id);
CREATE INDEX idx_workflow_conditions_condition_type ON workflow_conditions(condition_type);

-- =============================================
-- 6. 工作流自动化动作表 (workflow_actions)
-- 定义状态变更后自动执行的动作
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_actions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transition_id UUID NOT NULL REFERENCES workflow_transitions(id) ON DELETE CASCADE,
    action_type VARCHAR(30) NOT NULL CHECK (action_type IN (
        'assign_user',
        'assign_role',
        'set_field',
        'send_notification',
        'create_activity',
        'webhook',
        'set_due_date',
        'set_priority'
    )),
    action_config JSONB NOT NULL DEFAULT '{}',
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_actions_transition_id ON workflow_actions(transition_id);
CREATE INDEX idx_workflow_actions_action_type ON workflow_actions(action_type);

-- =============================================
-- 7. 工作流版本表 (workflow_versions)
-- 管理工作流配置的版本历史
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_config_id UUID NOT NULL REFERENCES workflow_configs(id) ON DELETE CASCADE,
    version_number INT NOT NULL DEFAULT 1,
    snapshot JSONB NOT NULL,
    change_description TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(workflow_config_id, version_number)
);

CREATE INDEX idx_workflow_versions_workflow_config_id ON workflow_versions(workflow_config_id);
CREATE INDEX idx_workflow_versions_is_active ON workflow_versions(is_active);

-- =============================================
-- 8. 工作流执行实例表 (workflow_instances)
-- 记录每个任务的工作流执行历史
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_instances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    workflow_config_id UUID NOT NULL REFERENCES workflow_configs(id) ON DELETE CASCADE,
    workflow_version_id UUID REFERENCES workflow_versions(id) ON DELETE SET NULL,
    current_state_id UUID REFERENCES workflow_states(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled', 'suspended')),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_instances_task_id ON workflow_instances(task_id);
CREATE INDEX idx_workflow_instances_workflow_config_id ON workflow_instances(workflow_config_id);
CREATE INDEX idx_workflow_instances_status ON workflow_instances(status);
CREATE INDEX idx_workflow_instances_created_by ON workflow_instances(created_by);

-- =============================================
-- 9. 工作流执行历史表 (workflow_instance_history)
-- 记录工作流实例的状态变更历史
-- =============================================
CREATE TABLE IF NOT EXISTS workflow_instance_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_instance_id UUID NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
    from_state_id UUID REFERENCES workflow_states(id) ON DELETE SET NULL,
    to_state_id UUID NOT NULL REFERENCES workflow_states(id) ON DELETE SET NULL,
    transition_id UUID REFERENCES workflow_transitions(id) ON DELETE SET NULL,
    triggered_by UUID REFERENCES users(id) ON DELETE SET NULL,
    comment TEXT,
    conditions_passed JSONB,
    actions_executed JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_workflow_instance_history_workflow_instance_id ON workflow_instance_history(workflow_instance_id);
CREATE INDEX idx_workflow_instance_history_triggered_by ON workflow_instance_history(triggered_by);
CREATE INDEX idx_workflow_instance_history_created_at ON workflow_instance_history(created_at);

-- =============================================
-- 10. 任务权限控制表 (task_permissions)
-- 任务级别的权限控制
-- =============================================
CREATE TABLE IF NOT EXISTS task_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    permission_type VARCHAR(20) NOT NULL CHECK (permission_type IN (
        'creator',
        'assignee',
        'follower',
        'custom'
    )),
    permissions JSONB NOT NULL DEFAULT '{"view": true, "comment": false, "edit": false, "change_status": false, "delete": false}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, user_id, permission_type)
);

CREATE INDEX idx_task_permissions_task_id ON task_permissions(task_id);
CREATE INDEX idx_task_permissions_user_id ON task_permissions(user_id);
CREATE INDEX idx_task_permissions_permission_type ON task_permissions(permission_type);

-- =============================================
-- 11. 字段权限配置表 (field_permissions)
-- 字段级别的权限控制
-- =============================================
CREATE TABLE IF NOT EXISTS field_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    resource_type VARCHAR(50) NOT NULL CHECK (resource_type IN ('task', 'project', 'milestone')),
    field_name VARCHAR(100) NOT NULL,
    field_label VARCHAR(100),
    visible_roles JSONB NOT NULL DEFAULT '["admin", "project_manager", "member"]',
    editable_roles JSONB NOT NULL DEFAULT '["admin", "project_manager"]',
    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(organization_id, resource_type, field_name)
);

CREATE INDEX idx_field_permissions_organization_id ON field_permissions(organization_id);
CREATE INDEX idx_field_permissions_resource_type ON field_permissions(resource_type);

-- =============================================
-- 12. 关键路径计算缓存表 (critical_path_cache)
-- 缓存关键路径计算结果，提升性能
-- =============================================
CREATE TABLE IF NOT EXISTS critical_path_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    critical_tasks JSONB NOT NULL,
    total_duration INT NOT NULL,
    start_date DATE,
    end_date DATE,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_critical_path_cache_project_id ON critical_path_cache(project_id);
CREATE INDEX idx_critical_path_cache_calculated_at ON critical_path_cache(calculated_at);
CREATE INDEX idx_critical_path_cache_expires_at ON critical_path_cache(expires_at);

-- =============================================
-- 13. 任务依赖变更通知记录表 (dependency_notifications)
-- 记录依赖变更的连锁通知
-- =============================================
CREATE TABLE IF NOT EXISTS dependency_notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    triggering_task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    affected_task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    notification_type VARCHAR(30) NOT NULL CHECK (notification_type IN (
        'delay',
        'completed',
        'priority_changed',
        'removed'
    )),
    message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dependency_notifications_triggering_task_id ON dependency_notifications(triggering_task_id);
CREATE INDEX idx_dependency_notifications_affected_task_id ON dependency_notifications(affected_task_id);
CREATE INDEX idx_dependency_notifications_notification_type ON dependency_notifications(notification_type);

-- =============================================
-- 14. 报表任务表 (report_jobs)
-- 异步报表生成任务队列
-- =============================================
CREATE TABLE IF NOT EXISTS report_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    report_type VARCHAR(50) NOT NULL CHECK (report_type IN (
        'project_summary',
        'task_completion',
        'team_workload',
        'custom'
    )),
    filters JSONB NOT NULL DEFAULT '{}',
    format VARCHAR(10) NOT NULL DEFAULT 'excel' CHECK (format IN ('excel', 'csv')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending', 'processing', 'completed', 'failed', 'cancelled'
    )),
    file_id UUID REFERENCES files(id) ON DELETE SET NULL,
    file_path VARCHAR(500),
    error_message TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_report_jobs_organization_id ON report_jobs(organization_id);
CREATE INDEX idx_report_jobs_user_id ON report_jobs(user_id);
CREATE INDEX idx_report_jobs_status ON report_jobs(status);
CREATE INDEX idx_report_jobs_report_type ON report_jobs(report_type);

-- =============================================
-- 15. 项目健康评分快照表 (project_health_snapshots)
-- 项目健康状况评分历史
-- =============================================
CREATE TABLE IF NOT EXISTS project_health_snapshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    overall_score INT NOT NULL,
    progress_score INT NOT NULL,
    quality_score INT NOT NULL,
    risk_score INT NOT NULL,
    budget_score INT NOT NULL,
    details JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_project_health_snapshots_project_id ON project_health_snapshots(project_id);
CREATE INDEX idx_project_health_snapshots_created_at ON project_health_snapshots(created_at);

-- =============================================
-- 初始化默认工作流配置
-- =============================================

-- 插入默认工作流配置
INSERT INTO workflow_configs (organization_id, name, description, project_type, is_default, is_active)
SELECT id, '默认工作流', '系统默认工作流：待处理 -> 进行中 -> 审核中 -> 已完成', 'default', true, true
FROM organizations
LIMIT 1;

-- 获取刚插入的默认工作流ID
DO $$
DECLARE
    wf_id UUID;
    start_state_id UUID;
    in_progress_state_id UUID;
    reviewing_state_id UUID;
    completed_state_id UUID;
BEGIN
    SELECT id INTO wf_id FROM workflow_configs WHERE project_type = 'default' LIMIT 1;
    
    IF wf_id IS NOT NULL THEN
        -- 插入工作流状态
        INSERT INTO workflow_states (workflow_config_id, state_key, state_name, state_type, color, display_order, is_initial, is_terminal)
        VALUES 
            (wf_id, 'pending', '待处理', 'start', '#6b7280', 1, true, false),
            (wf_id, 'in_progress', '进行中', 'normal', '#3b82f6', 2, false, false),
            (wf_id, 'reviewing', '审核中', 'intermediate', '#f59e0b', 3, false, false),
            (wf_id, 'completed', '已完成', 'end', '#10b981', 4, false, true);
        
        -- 获取状态ID
        SELECT id INTO start_state_id FROM workflow_states WHERE workflow_config_id = wf_id AND state_key = 'pending';
        SELECT id INTO in_progress_state_id FROM workflow_states WHERE workflow_config_id = wf_id AND state_key = 'in_progress';
        SELECT id INTO reviewing_state_id FROM workflow_states WHERE workflow_config_id = wf_id AND state_key = 'reviewing';
        SELECT id INTO completed_state_id FROM workflow_states WHERE workflow_config_id = wf_id AND state_key = 'completed';
        
        -- 插入流转规则
        INSERT INTO workflow_transitions (workflow_config_id, from_state_id, to_state_id, transition_name, transition_key, display_order)
        VALUES 
            (wf_id, start_state_id, in_progress_state_id, '开始处理', 'start_work', 1),
            (wf_id, in_progress_state_id, reviewing_state_id, '提交审核', 'submit_review', 2),
            (wf_id, reviewing_state_id, in_progress_state_id, '退回修改', 'send_back', 3),
            (wf_id, reviewing_state_id, completed_state_id, '完成', 'complete', 4);
    END IF;
END $$;

-- 初始化字段权限配置
INSERT INTO field_permissions (organization_id, resource_type, field_name, field_label, visible_roles, editable_roles, is_required, is_system)
SELECT o.id, 'task', 'actual_hours', '实际工时', '["admin", "project_manager"]', '["admin", "project_manager"]', false, true
FROM organizations o
ON CONFLICT (organization_id, resource_type, field_name) DO NOTHING;

INSERT INTO field_permissions (organization_id, resource_type, field_name, field_label, visible_roles, editable_roles, is_required, is_system)
SELECT o.id, 'task', 'estimated_hours', '预估工时', '["admin", "project_manager", "member"]', '["admin", "project_manager"]', false, true
FROM organizations o
ON CONFLICT (organization_id, resource_type, field_name) DO NOTHING;
