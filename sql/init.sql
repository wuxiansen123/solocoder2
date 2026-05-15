CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE tenants (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    contact_email VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE tenant_quotas (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id) UNIQUE,
    max_tasks INTEGER NOT NULL DEFAULT 100,
    max_parallel_executions INTEGER NOT NULL DEFAULT 50,
    max_monthly_executions INTEGER NOT NULL DEFAULT 100000,
    current_tasks INTEGER NOT NULL DEFAULT 0,
    current_parallel_executions INTEGER NOT NULL DEFAULT 0,
    monthly_executions INTEGER NOT NULL DEFAULT 0,
    quota_updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER REFERENCES tenants(id),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'viewer',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE tasks (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(20) NOT NULL,
    cron_expression VARCHAR(100),
    interval_seconds INTEGER,
    delay_seconds INTEGER,
    handler_key VARCHAR(255) NOT NULL,
    params JSONB DEFAULT '{}',
    timeout_seconds INTEGER NOT NULL DEFAULT 300,
    retry_count INTEGER NOT NULL DEFAULT 3,
    retry_interval_seconds INTEGER NOT NULL DEFAULT 10,
    status VARCHAR(20) NOT NULL DEFAULT 'paused',
    tags JSONB DEFAULT '[]',
    next_run_at TIMESTAMP,
    missed_schedule_strategy VARCHAR(20) NOT NULL DEFAULT 'compensate',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE task_versions (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    version INTEGER NOT NULL DEFAULT 1,
    handler_code_base64 TEXT,
    config JSONB DEFAULT '{}',
    created_by INTEGER REFERENCES users(id),
    status VARCHAR(20) NOT NULL DEFAULT 'testing',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE canary_configs (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    version_id INTEGER NOT NULL REFERENCES task_versions(id),
    weight INTEGER NOT NULL DEFAULT 0,
    auto_rollback_enabled BOOLEAN NOT NULL DEFAULT true,
    failure_threshold DECIMAL(5,2) NOT NULL DEFAULT 5.00,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE canary_stats (
    id SERIAL PRIMARY KEY,
    version_id INTEGER NOT NULL REFERENCES task_versions(id),
    total_executions INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    avg_duration_ms BIGINT NOT NULL DEFAULT 0,
    aggregated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE workflows (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE workflow_nodes (
    id SERIAL PRIMARY KEY,
    workflow_id INTEGER NOT NULL REFERENCES workflows(id),
    name VARCHAR(100) NOT NULL,
    task_id INTEGER REFERENCES tasks(id),
    in_degree INTEGER NOT NULL DEFAULT 0,
    out_degree INTEGER NOT NULL DEFAULT 0,
    condition_expression TEXT,
    input_mapping JSONB DEFAULT '{}',
    output_mapping JSONB DEFAULT '{}',
    position_x INTEGER NOT NULL DEFAULT 0,
    position_y INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE workflow_edges (
    id SERIAL PRIMARY KEY,
    workflow_id INTEGER NOT NULL REFERENCES workflows(id),
    source_node_id INTEGER NOT NULL REFERENCES workflow_nodes(id),
    target_node_id INTEGER NOT NULL REFERENCES workflow_nodes(id),
    condition_expression TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE workflow_instances (
    id SERIAL PRIMARY KEY,
    workflow_id INTEGER NOT NULL REFERENCES workflows(id),
    version INTEGER NOT NULL DEFAULT 1,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    status VARCHAR(20) NOT NULL DEFAULT 'running',
    trigger_type VARCHAR(20) NOT NULL DEFAULT 'manual',
    triggered_by INTEGER REFERENCES users(id),
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP,
    context JSONB DEFAULT '{}',
    trace_id VARCHAR(36) NOT NULL
);

CREATE TABLE workflow_node_instances (
    id SERIAL PRIMARY KEY,
    workflow_instance_id INTEGER NOT NULL REFERENCES workflow_instances(id),
    node_id INTEGER NOT NULL REFERENCES workflow_nodes(id),
    task_instance_id INTEGER REFERENCES task_instances(id),
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    output JSONB,
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE task_instances (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    scheduled_at TIMESTAMP NOT NULL,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    trace_id VARCHAR(36) NOT NULL,
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retry_count INTEGER NOT NULL DEFAULT 3,
    worker_id INTEGER,
    version_id INTEGER REFERENCES task_versions(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE workers (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    hostname VARCHAR(255) NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    port INTEGER NOT NULL,
    tags JSONB DEFAULT '[]',
    max_parallel INTEGER NOT NULL DEFAULT 5,
    current_running INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'offline',
    last_heartbeat TIMESTAMP NOT NULL DEFAULT NOW(),
    registered_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE dead_letter_tasks (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    task_instance_id INTEGER NOT NULL REFERENCES task_instances(id),
    task_name VARCHAR(255) NOT NULL,
    params JSONB DEFAULT '{}',
    failure_reason TEXT,
    failed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    retry_count INTEGER NOT NULL DEFAULT 0,
    processed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE task_logs (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER REFERENCES tenants(id),
    instance_id INTEGER REFERENCES task_instances(id),
    trace_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(20) NOT NULL,
    content TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER REFERENCES tenants(id),
    user_id INTEGER REFERENCES users(id),
    operation_type VARCHAR(50) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id INTEGER,
    request_params JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE alert_rules (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(30) NOT NULL,
    threshold DECIMAL(10,2) NOT NULL,
    evaluation_period_seconds INTEGER NOT NULL DEFAULT 300,
    notification_channel VARCHAR(20) NOT NULL DEFAULT 'webhook',
    notification_address TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'enabled',
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE alert_history (
    id SERIAL PRIMARY KEY,
    rule_id INTEGER NOT NULL REFERENCES alert_rules(id),
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    triggered_at TIMESTAMP NOT NULL DEFAULT NOW(),
    trigger_value DECIMAL(10,2) NOT NULL,
    message TEXT NOT NULL,
    acknowledged BOOLEAN NOT NULL DEFAULT false,
    acknowledged_by INTEGER REFERENCES users(id),
    acknowledged_at TIMESTAMP
);

CREATE TABLE task_calendar (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL REFERENCES tenants(id),
    blacklist_type VARCHAR(20) NOT NULL DEFAULT 'daily',
    start_date DATE NOT NULL,
    end_date DATE,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_tenant_status_next_run ON tasks(tenant_id, status, next_run_at);
CREATE INDEX idx_task_instances_tenant_status ON task_instances(tenant_id, status);
CREATE INDEX idx_task_instances_trace_id ON task_instances(trace_id);
CREATE INDEX idx_workers_tenant_status ON workers(tenant_id, status);
CREATE INDEX idx_task_logs_trace_id ON task_logs(trace_id);
CREATE INDEX idx_task_logs_instance_id ON task_logs(instance_id);
CREATE INDEX idx_audit_logs_tenant_user_id ON audit_logs(tenant_id, user_id);
CREATE INDEX idx_workflows_tenant_id ON workflows(tenant_id);
CREATE INDEX idx_workflow_nodes_workflow_id ON workflow_nodes(workflow_id);
CREATE INDEX idx_workflow_edges_workflow_id ON workflow_edges(workflow_id);
CREATE INDEX idx_workflow_instances_tenant_status ON workflow_instances(tenant_id, status);
CREATE INDEX idx_alert_rules_tenant_status ON alert_rules(tenant_id, status);
CREATE INDEX idx_alert_history_tenant_ack ON alert_history(tenant_id, acknowledged);
CREATE INDEX idx_task_calendar_tenant_date ON task_calendar(tenant_id, start_date);
CREATE INDEX idx_task_versions_task_id ON task_versions(task_id);

INSERT INTO tenants (name, contact_email, status) VALUES 
('default', 'admin@example.com', 'active');

INSERT INTO tenant_quotas (tenant_id, max_tasks, max_parallel_executions, max_monthly_executions) VALUES 
(1, 100, 50, 100000);

INSERT INTO users (tenant_id, username, password_hash, role, status) VALUES 
(1, 'admin', '$2b$10$EixZaY3s7vjRjMRC/.R6/.R6/.R6/.R6/.R6/.R6/.R6', 'super_admin', 'active');
