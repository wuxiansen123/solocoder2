-- =============================================
-- 会员订阅管理系统 - 数据库初始化脚本
-- 数据库: PostgreSQL
-- =============================================

-- 扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================
-- 1. 用户表
-- =============================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    avatar_url VARCHAR(500),
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'finance')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified_at TIMESTAMPTZ,
    phone_verified_at TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_created_at ON users(created_at);

-- =============================================
-- 2. 会员等级表
-- =============================================
CREATE TABLE IF NOT EXISTS membership_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    min_subscription_value DECIMAL(10,2) DEFAULT 0,
    upgrade_criteria JSONB,
    downgrade_criteria JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_membership_tiers_code ON membership_tiers(code);
CREATE INDEX idx_membership_tiers_is_active ON membership_tiers(is_active);

-- =============================================
-- 3. 会员等级权益配置表
-- =============================================
CREATE TABLE IF NOT EXISTS membership_tier_benefits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tier_id UUID NOT NULL REFERENCES membership_tiers(id) ON DELETE CASCADE,
    benefit_type VARCHAR(50) NOT NULL,
    benefit_key VARCHAR(100) NOT NULL,
    benefit_value TEXT,
    benefit_metadata JSONB,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tier_id, benefit_key)
);

CREATE INDEX idx_membership_tier_benefits_tier_id ON membership_tier_benefits(tier_id);
CREATE INDEX idx_membership_tier_benefits_type ON membership_tier_benefits(benefit_type);

-- =============================================
-- 4. 订阅计划表
-- =============================================
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tier_id UUID NOT NULL REFERENCES membership_tiers(id) ON DELETE RESTRICT,
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly', 'custom')),
    billing_interval INT NOT NULL DEFAULT 1,
    base_price DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'CNY',
    pricing_strategy VARCHAR(20) NOT NULL DEFAULT 'standard' CHECK (pricing_strategy IN ('standard', 'tiered', 'volume', 'package')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    has_trial BOOLEAN NOT NULL DEFAULT FALSE,
    trial_days INT DEFAULT 0,
    is_visible BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    stripe_product_id VARCHAR(100),
    stripe_price_id VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_subscription_plans_tier_id ON subscription_plans(tier_id);
CREATE INDEX idx_subscription_plans_code ON subscription_plans(code);
CREATE INDEX idx_subscription_plans_is_active ON subscription_plans(is_active);
CREATE INDEX idx_subscription_plans_billing_cycle ON subscription_plans(billing_cycle);

-- =============================================
-- 5. 定价策略表（阶梯定价/折扣定价）
-- =============================================
CREATE TABLE IF NOT EXISTS pricing_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
    min_quantity INT NOT NULL DEFAULT 1,
    max_quantity INT,
    unit_price DECIMAL(10,2) NOT NULL,
    discount_percentage DECIMAL(5,2) DEFAULT 0,
    discount_type VARCHAR(20) CHECK (discount_type IN ('percentage', 'fixed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pricing_tiers_plan_id ON pricing_tiers(plan_id);

-- =============================================
-- 6. 用户订阅表
-- =============================================
CREATE TABLE IF NOT EXISTS user_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    tier_id UUID NOT NULL REFERENCES membership_tiers(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending', 'active', 'paused', 'cancelled', 'expired', 'past_due', 'trialing'
    )),
    quantity INT NOT NULL DEFAULT 1,
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end TIMESTAMPTZ NOT NULL,
    trial_start TIMESTAMPTZ,
    trial_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    next_billing_at TIMESTAMPTZ,
    stripe_subscription_id VARCHAR(100),
    stripe_customer_id VARCHAR(100),
    auto_renew BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX idx_user_subscriptions_plan_id ON user_subscriptions(plan_id);
CREATE INDEX idx_user_subscriptions_status ON user_subscriptions(status);
CREATE INDEX idx_user_subscriptions_current_period_end ON user_subscriptions(current_period_end);
CREATE INDEX idx_user_subscriptions_next_billing_at ON user_subscriptions(next_billing_at);
CREATE INDEX idx_user_subscriptions_tier_id ON user_subscriptions(tier_id);

-- =============================================
-- 7. 订阅变更历史表
-- =============================================
CREATE TABLE IF NOT EXISTS subscription_changes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES user_subscriptions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    change_type VARCHAR(30) NOT NULL CHECK (change_type IN (
        'new', 'renew', 'upgrade', 'downgrade', 'cancel', 'reactivate', 'pause', 'resume', 'expire'
    )),
    old_plan_id UUID REFERENCES subscription_plans(id),
    new_plan_id UUID REFERENCES subscription_plans(id),
    old_tier_id UUID REFERENCES membership_tiers(id),
    new_tier_id UUID REFERENCES membership_tiers(id),
    old_status VARCHAR(20),
    new_status VARCHAR(20),
    change_metadata JSONB,
    description TEXT,
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_subscription_changes_subscription_id ON subscription_changes(subscription_id);
CREATE INDEX idx_subscription_changes_user_id ON subscription_changes(user_id);
CREATE INDEX idx_subscription_changes_change_type ON subscription_changes(change_type);
CREATE INDEX idx_subscription_changes_created_at ON subscription_changes(created_at);

-- =============================================
-- 8. 发票表
-- =============================================
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES user_subscriptions(id) ON DELETE SET NULL,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'open', 'paid', 'void', 'uncollectible'
    )),
    billing_cycle VARCHAR(20),
    billing_address JSONB,
    total_amount DECIMAL(10,2) NOT NULL,
    subtotal_amount DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    currency VARCHAR(3) NOT NULL DEFAULT 'CNY',
    due_date TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    payment_method VARCHAR(30),
    stripe_invoice_id VARCHAR(100),
    pdf_url VARCHAR(500),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_invoices_user_id ON invoices(user_id);
CREATE INDEX idx_invoices_subscription_id ON invoices(subscription_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_invoice_number ON invoices(invoice_number);
CREATE INDEX idx_invoices_due_date ON invoices(due_date);
CREATE INDEX idx_invoices_created_at ON invoices(created_at);

-- =============================================
-- 9. 发票项目表
-- =============================================
CREATE TABLE IF NOT EXISTS invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES user_subscriptions(id),
    plan_id UUID REFERENCES subscription_plans(id),
    description TEXT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    period_start TIMESTAMPTZ,
    period_end TIMESTAMPTZ,
    item_type VARCHAR(30) CHECK (item_type IN ('subscription', 'addon', 'one_time', 'setup_fee', 'proration')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_invoice_items_invoice_id ON invoice_items(invoice_id);
CREATE INDEX idx_invoice_items_subscription_id ON invoice_items(subscription_id);

-- =============================================
-- 10. 支付记录表
-- =============================================
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
    payment_method VARCHAR(30) NOT NULL,
    payment_provider VARCHAR(30) NOT NULL CHECK (payment_provider IN ('stripe', 'alipay', 'wechat', 'manual')),
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'CNY',
    status VARCHAR(20) NOT NULL CHECK (status IN (
        'pending', 'succeeded', 'failed', 'refunded', 'partially_refunded', 'cancelled'
    )),
    stripe_payment_intent_id VARCHAR(100),
    stripe_charge_id VARCHAR(100),
    external_payment_id VARCHAR(100),
    failure_reason TEXT,
    refund_amount DECIMAL(10,2) DEFAULT 0,
    refund_reason TEXT,
    payment_metadata JSONB,
    succeeded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_payments_user_id ON payments(user_id);
CREATE INDEX idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_provider ON payments(payment_provider);
CREATE INDEX idx_payments_created_at ON payments(created_at);

-- =============================================
-- 11. 账单周期记录表
-- =============================================
CREATE TABLE IF NOT EXISTS billing_cycles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES user_subscriptions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cycle_start TIMESTAMPTZ NOT NULL,
    cycle_end TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('active', 'completed', 'refunded', 'prorated')),
    amount DECIMAL(10,2) NOT NULL,
    proration_amount DECIMAL(10,2) DEFAULT 0,
    invoice_id UUID REFERENCES invoices(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_billing_cycles_subscription_id ON billing_cycles(subscription_id);
CREATE INDEX idx_billing_cycles_user_id ON billing_cycles(user_id);
CREATE INDEX idx_billing_cycles_cycle_end ON billing_cycles(cycle_end);

-- =============================================
-- 12. 自动续费尝试记录表
-- =============================================
CREATE TABLE IF NOT EXISTS subscription_renewal_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES user_subscriptions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attempt_number INT NOT NULL DEFAULT 1,
    max_attempts INT NOT NULL DEFAULT 3,
    status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed')),
    error_message TEXT,
    retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_renewal_attempts_subscription_id ON subscription_renewal_attempts(subscription_id);
CREATE INDEX idx_renewal_attempts_status ON subscription_renewal_attempts(status);
CREATE INDEX idx_renewal_attempts_retry_at ON subscription_renewal_attempts(retry_at);

-- =============================================
-- 13. 系统配置表
-- =============================================
CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- 14. 审计日志表
-- =============================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- =============================================
-- 初始化数据
-- =============================================

-- 会员等级
INSERT INTO membership_tiers (code, name, description, display_order, is_active) VALUES
('free', '免费版', '基础功能，适合个人试用', 1, TRUE),
('pro', '专业版', '高级功能，适合专业用户', 2, TRUE),
('enterprise', '企业版', '企业级功能，适合团队使用', 3, TRUE);

-- 免费版权益
INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'storage', 'storage_quota_gb', '5', '存储配额 5GB'
FROM membership_tiers WHERE code = 'free';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'api', 'api_calls_per_day', '1000', '每日 API 调用上限 1000 次'
FROM membership_tiers WHERE code = 'free';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'feature', 'advanced_analytics', 'false', '高级数据分析'
FROM membership_tiers WHERE code = 'free';

-- 专业版权益
INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'storage', 'storage_quota_gb', '100', '存储配额 100GB'
FROM membership_tiers WHERE code = 'pro';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'api', 'api_calls_per_day', '10000', '每日 API 调用上限 10000 次'
FROM membership_tiers WHERE code = 'pro';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'feature', 'advanced_analytics', 'true', '高级数据分析'
FROM membership_tiers WHERE code = 'pro';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'support', 'priority_support', 'true', '优先技术支持'
FROM membership_tiers WHERE code = 'pro';

-- 企业版权益
INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'storage', 'storage_quota_gb', '1000', '存储配额 1TB'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'api', 'api_calls_per_day', '100000', '每日 API 调用上限 100000 次'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'feature', 'advanced_analytics', 'true', '高级数据分析'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'feature', 'custom_branding', 'true', '自定义品牌'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'feature', 'sso_integration', 'true', 'SSO 单点登录'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'support', 'priority_support', 'true', '优先技术支持'
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO membership_tier_benefits (tier_id, benefit_type, benefit_key, benefit_value, description)
SELECT id, 'support', 'dedicated_manager', 'true', '专属客户经理'
FROM membership_tiers WHERE code = 'enterprise';

-- 订阅计划
INSERT INTO subscription_plans (tier_id, code, name, description, billing_cycle, billing_interval, base_price, is_active, has_trial, trial_days, sort_order)
SELECT id, 'pro_monthly', '专业版 - 月度', '专业版月度订阅', 'monthly', 1, 99.00, TRUE, TRUE, 14, 1
FROM membership_tiers WHERE code = 'pro';

INSERT INTO subscription_plans (tier_id, code, name, description, billing_cycle, billing_interval, base_price, is_active, has_trial, trial_days, sort_order)
SELECT id, 'pro_yearly', '专业版 - 年度', '专业版年度订阅，节省 17%', 'yearly', 1, 999.00, TRUE, TRUE, 14, 2
FROM membership_tiers WHERE code = 'pro';

INSERT INTO subscription_plans (tier_id, code, name, description, billing_cycle, billing_interval, base_price, is_active, has_trial, trial_days, sort_order)
SELECT id, 'enterprise_monthly', '企业版 - 月度', '企业版月度订阅', 'monthly', 1, 499.00, TRUE, FALSE, 0, 3
FROM membership_tiers WHERE code = 'enterprise';

INSERT INTO subscription_plans (tier_id, code, name, description, billing_cycle, billing_interval, base_price, is_active, has_trial, trial_days, sort_order)
SELECT id, 'enterprise_yearly', '企业版 - 年度', '企业版年度订阅，节省 17%', 'yearly', 1, 4999.00, TRUE, FALSE, 0, 4
FROM membership_tiers WHERE code = 'enterprise';

-- 阶梯定价示例（企业版按用户数）
INSERT INTO pricing_tiers (plan_id, min_quantity, max_quantity, unit_price, discount_percentage, discount_type)
SELECT id, 1, 10, 499.00, 0, 'percentage'
FROM subscription_plans WHERE code = 'enterprise_monthly';

INSERT INTO pricing_tiers (plan_id, min_quantity, max_quantity, unit_price, discount_percentage, discount_type)
SELECT id, 11, 50, 449.00, 10, 'percentage'
FROM subscription_plans WHERE code = 'enterprise_monthly';

INSERT INTO pricing_tiers (plan_id, min_quantity, max_quantity, unit_price, discount_percentage, discount_type)
SELECT id, 51, NULL, 399.00, 20, 'percentage'
FROM subscription_plans WHERE code = 'enterprise_monthly';

-- 系统设置
INSERT INTO system_settings (setting_key, setting_value, description) VALUES
('renewal_attempts', '{"max_attempts": 3, "retry_interval_hours": [4, 8, 24]}', '自动续费重试配置'),
('reminder_days', '{"expiration": [7, 3, 1], "trial_expiration": [3, 1]}', '提醒天数配置'),
('tax_rate', '{"rate": 0.13, "enabled": false}', '税率配置');
