-- =============================================
-- 会员订阅管理系统 - 智能定价与促销引擎
-- 数据库迁移脚本
-- =============================================

-- =============================================
-- 1. 优惠券模板表
-- =============================================
CREATE TABLE IF NOT EXISTS coupon_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    coupon_type VARCHAR(20) NOT NULL CHECK (coupon_type IN ('fixed', 'percentage', 'free_trial')),
    discount_value DECIMAL(10,2) NOT NULL,
    discount_percentage DECIMAL(5,2),
    minimum_order_value DECIMAL(10,2) DEFAULT 0,
    maximum_discount DECIMAL(10,2),
    total_quantity INT NOT NULL DEFAULT 0,
    used_quantity INT NOT NULL DEFAULT 0,
    per_user_limit INT DEFAULT 1,
    per_device_limit INT DEFAULT 1,
    valid_from TIMESTAMPTZ,
    valid_until TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    applies_to_plans JSONB,
    applies_to_tiers JSONB,
    eligibility_rules JSONB,
    redemption_rules JSONB,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_coupon_templates_code ON coupon_templates(code);
CREATE INDEX idx_coupon_templates_type ON coupon_templates(coupon_type);
CREATE INDEX idx_coupon_templates_active ON coupon_templates(is_active);
CREATE INDEX idx_coupon_templates_valid ON coupon_templates(valid_from, valid_until);

-- =============================================
-- 2. 用户优惠券表
-- =============================================
CREATE TABLE IF NOT EXISTS user_coupons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_id UUID NOT NULL REFERENCES coupon_templates(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    coupon_code VARCHAR(50) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'revoked')),
    source VARCHAR(30) CHECK (source IN ('bulk', 'direct', 'promotion', 'referral')),
    source_metadata JSONB,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valid_from TIMESTAMPTZ,
    valid_until TIMESTAMPTZ,
    used_at TIMESTAMPTZ,
    used_by_order_id UUID,
    device_fingerprint VARCHAR(255),
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_coupons_user_id ON user_coupons(user_id);
CREATE INDEX idx_user_coupons_template_id ON user_coupons(template_id);
CREATE INDEX idx_user_coupons_status ON user_coupons(status);
CREATE INDEX idx_user_coupons_code ON user_coupons(coupon_code);
CREATE INDEX idx_user_coupons_valid_until ON user_coupons(valid_until);
CREATE INDEX idx_user_coupons_device ON user_coupons(device_fingerprint);

-- =============================================
-- 3. 优惠券使用记录表
-- =============================================
CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    coupon_id UUID NOT NULL REFERENCES user_coupons(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES coupon_templates(id) ON DELETE RESTRICT,
    order_id UUID,
    subscription_id UUID REFERENCES user_subscriptions(id),
    invoice_id UUID REFERENCES invoices(id),
    discount_applied DECIMAL(10,2) NOT NULL,
    original_amount DECIMAL(10,2) NOT NULL,
    final_amount DECIMAL(10,2) NOT NULL,
    redemption_metadata JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    device_fingerprint VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_coupon_redemptions_coupon_id ON coupon_redemptions(coupon_id);
CREATE INDEX idx_coupon_redemptions_user_id ON coupon_redemptions(user_id);
CREATE INDEX idx_coupon_redemptions_template_id ON coupon_redemptions(template_id);
CREATE INDEX idx_coupon_redemptions_created_at ON coupon_redemptions(created_at);

-- =============================================
-- 4. 促销活动表
-- =============================================
CREATE TABLE IF NOT EXISTS promotions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    promotion_type VARCHAR(30) NOT NULL CHECK (promotion_type IN (
        'time_limited_discount',
        'buy_one_get_one',
        'first_month_special',
        'bundle_deal',
        'flash_sale',
        'loyalty_reward',
        'referral_bonus'
    )),
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled'
    )),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    timezone VARCHAR(50) DEFAULT 'Asia/Shanghai',
    discount_type VARCHAR(20) CHECK (discount_type IN ('percentage', 'fixed', 'free')),
    discount_value DECIMAL(10,2),
    discount_percentage DECIMAL(5,2),
    maximum_discount DECIMAL(10,2),
    minimum_order_value DECIMAL(10,2) DEFAULT 0,
    usage_limit INT DEFAULT 0,
    usage_count INT NOT NULL DEFAULT 0,
    per_user_limit INT DEFAULT 1,
    target_audience JSONB,
    eligibility_rules JSONB,
    applicable_plans JSONB,
    applicable_tiers JSONB,
    auto_apply BOOLEAN DEFAULT FALSE,
    stackable BOOLEAN DEFAULT FALSE,
    display_settings JSONB,
    tracking_pixels JSONB,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_promotions_code ON promotions(code);
CREATE INDEX idx_promotions_type ON promotions(promotion_type);
CREATE INDEX idx_promotions_status ON promotions(status);
CREATE INDEX idx_promotions_time ON promotions(start_time, end_time);

-- =============================================
-- 5. 促销活动规则表
-- =============================================
CREATE TABLE IF NOT EXISTS promotion_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    promotion_id UUID NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN (
        'new_user_only',
        'tier_restricted',
        'plan_restricted',
        'subscription_count',
        'first_purchase',
        'date_range',
        'custom_condition'
    )),
    rule_config JSONB NOT NULL,
    rule_order INT NOT NULL DEFAULT 0,
    is_negative BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_promotion_rules_promotion_id ON promotion_rules(promotion_id);
CREATE INDEX idx_promotion_rules_type ON promotion_rules(rule_type);

-- =============================================
-- 6. 促销活动参与记录表
-- =============================================
CREATE TABLE IF NOT EXISTS promotion_participations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    promotion_id UUID NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES user_subscriptions(id),
    order_id UUID,
    discount_applied DECIMAL(10,2) NOT NULL,
    original_amount DECIMAL(10,2) NOT NULL,
    final_amount DECIMAL(10,2) NOT NULL,
    participation_metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_promotion_participations_promotion_id ON promotion_participations(promotion_id);
CREATE INDEX idx_promotion_participations_user_id ON promotion_participations(user_id);
CREATE INDEX idx_promotion_participations_created_at ON promotion_participations(created_at);

-- =============================================
-- 7. 动态定价规则表
-- =============================================
CREATE TABLE IF NOT EXISTS dynamic_pricing_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN (
        'usage_based',
        'long_term_discount',
        'loyalty_discount',
        'ab_test_variant',
        'time_based',
        'segment_based'
    )),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority INT NOT NULL DEFAULT 0,
    conditions JSONB,
    adjustments JSONB,
    target_plans JSONB,
    target_tiers JSONB,
    effective_from TIMESTAMPTZ,
    effective_until TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dynamic_pricing_rules_type ON dynamic_pricing_rules(rule_type);
CREATE INDEX idx_dynamic_pricing_rules_active ON dynamic_pricing_rules(is_active);
CREATE INDEX idx_dynamic_pricing_rules_priority ON dynamic_pricing_rules(priority);

-- =============================================
-- 8. 使用量阶梯定价表
-- =============================================
CREATE TABLE IF NOT EXISTS usage_pricing_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id UUID NOT NULL REFERENCES dynamic_pricing_rules(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id),
    tier_id UUID REFERENCES membership_tiers(id),
    min_usage INT NOT NULL DEFAULT 0,
    max_usage INT,
    price_adjustment_type VARCHAR(20) CHECK (price_adjustment_type IN ('fixed', 'percentage')),
    price_adjustment DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_usage_pricing_tiers_rule_id ON usage_pricing_tiers(rule_id);
CREATE INDEX idx_usage_pricing_tiers_plan_id ON usage_pricing_tiers(plan_id);
CREATE INDEX idx_usage_pricing_tiers_usage ON usage_pricing_tiers(min_usage, max_usage);

-- =============================================
-- 9. 长期订阅折扣表
-- =============================================
CREATE TABLE IF NOT EXISTS long_term_discounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id UUID NOT NULL REFERENCES dynamic_pricing_rules(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id),
    billing_cycles INT NOT NULL,
    discount_percentage DECIMAL(5,2) NOT NULL,
    discount_amount DECIMAL(10,2),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_long_term_discounts_rule_id ON long_term_discounts(rule_id);
CREATE INDEX idx_long_term_discounts_plan_id ON long_term_discounts(plan_id);
CREATE INDEX idx_long_term_discounts_cycles ON long_term_discounts(billing_cycles);

-- =============================================
-- 10. 老用户忠诚度折扣表
-- =============================================
CREATE TABLE IF NOT EXISTS loyalty_discounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_id UUID NOT NULL REFERENCES dynamic_pricing_rules(id) ON DELETE CASCADE,
    min_months_active INT NOT NULL,
    max_months_active INT,
    discount_percentage DECIMAL(5,2) NOT NULL,
    tier_restrictions JSONB,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_loyalty_discounts_rule_id ON loyalty_discounts(rule_id);
CREATE INDEX idx_loyalty_discounts_months ON loyalty_discounts(min_months_active, max_months_active);

-- =============================================
-- 11. 升降级推荐记录表
-- =============================================
CREATE TABLE IF NOT EXISTS upgrade_recommendations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    current_subscription_id UUID REFERENCES user_subscriptions(id),
    recommended_plan_id UUID REFERENCES subscription_plans(id),
    recommended_tier_id UUID REFERENCES membership_tiers(id),
    recommendation_type VARCHAR(30) CHECK (recommendation_type IN ('upgrade', 'downgrade', 'sidegrade')),
    recommendation_reason TEXT,
    expected_benefits JSONB,
    price_impact JSONB,
    is_accepted BOOLEAN,
    accepted_at TIMESTAMPTZ,
    display_count INT DEFAULT 0,
    click_count INT DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_upgrade_recommendations_user_id ON upgrade_recommendations(user_id);
CREATE INDEX idx_upgrade_recommendations_subscription_id ON upgrade_recommendations(current_subscription_id);
CREATE INDEX idx_upgrade_recommendations_type ON upgrade_recommendations(recommendation_type);
CREATE INDEX idx_upgrade_recommendations_created_at ON upgrade_recommendations(created_at);

-- =============================================
-- 12. 升降级价格试算记录表
-- =============================================
CREATE TABLE IF NOT EXISTS tier_change_calculations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES user_subscriptions(id),
    old_plan_id UUID REFERENCES subscription_plans(id),
    new_plan_id UUID REFERENCES subscription_plans(id),
    change_type VARCHAR(20) CHECK (change_type IN ('upgrade', 'downgrade')),
    effective_strategy VARCHAR(20) CHECK (effective_strategy IN ('immediate', 'next_cycle')),
    proration_amount DECIMAL(10,2),
    refund_amount DECIMAL(10,2),
    additional_charge DECIMAL(10,2),
    total_amount DECIMAL(10,2),
    calculation_details JSONB,
    data_retention_strategy VARCHAR(30) CHECK (data_retention_strategy IN (
        'readonly', 'frozen', 'archived', 'deleted', 'unlimited'
    )),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tier_change_calculations_user_id ON tier_change_calculations(user_id);
CREATE INDEX idx_tier_change_calculations_subscription_id ON tier_change_calculations(subscription_id);
CREATE INDEX idx_tier_change_calculations_created_at ON tier_change_calculations(created_at);

-- =============================================
-- 13. A/B 测试定价实验表
-- =============================================
CREATE TABLE IF NOT EXISTS pricing_ab_tests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    control_plan_id UUID REFERENCES subscription_plans(id),
    variant_plan_id UUID REFERENCES subscription_plans(id),
    control_price DECIMAL(10,2) NOT NULL,
    variant_price DECIMAL(10,2) NOT NULL,
    traffic_split INT NOT NULL DEFAULT 50,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'running', 'paused', 'completed', 'cancelled'
    )),
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    target_segment JSONB,
    metrics JSONB,
    winner VARCHAR(10) CHECK (winner IN ('control', 'variant', 'tie')),
    statistical_significance DECIMAL(5,4),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pricing_ab_tests_status ON pricing_ab_tests(status);
CREATE INDEX idx_pricing_ab_tests_time ON pricing_ab_tests(start_time, end_time);

-- =============================================
-- 14. 用户使用量统计表
-- =============================================
CREATE TABLE IF NOT EXISTS user_usage_stats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES user_subscriptions(id),
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    storage_used_gb DECIMAL(10,2) DEFAULT 0,
    api_calls INT DEFAULT 0,
    active_days INT DEFAULT 0,
    feature_usage JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, subscription_id, period_start)
);

CREATE INDEX idx_user_usage_stats_user_id ON user_usage_stats(user_id);
CREATE INDEX idx_user_usage_stats_subscription_id ON user_usage_stats(subscription_id);
CREATE INDEX idx_user_usage_stats_period ON user_usage_stats(period_start, period_end);

-- =============================================
-- 初始化数据
-- =============================================

-- 长期订阅折扣
INSERT INTO dynamic_pricing_rules (name, description, rule_type, is_active, priority, conditions, adjustments, created_at) VALUES
('年度订阅折扣', '订阅1年享受17%折扣', 'long_term_discount', TRUE, 1, '{"billing_cycles": 12}', '{"discount_percentage": 17}', CURRENT_TIMESTAMP),
('季度订阅折扣', '订阅3个月享受10%折扣', 'long_term_discount', TRUE, 2, '{"billing_cycles": 3}', '{"discount_percentage": 10}', CURRENT_TIMESTAMP);

-- 忠诚度折扣
INSERT INTO dynamic_pricing_rules (name, description, rule_type, is_active, priority, conditions, adjustments, created_at) VALUES
('老用户专属折扣', '订阅满6个月享受5%续费折扣', 'loyalty_discount', TRUE, 3, '{"min_months": 6}', '{"discount_percentage": 5}', CURRENT_TIMESTAMP),
('忠实用户尊享', '订阅满12个月享受8%续费折扣', 'loyalty_discount', TRUE, 4, '{"min_months": 12}', '{"discount_percentage": 8}', CURRENT_TIMESTAMP);
