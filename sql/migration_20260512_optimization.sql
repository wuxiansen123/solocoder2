-- =========================================================
-- 会员订阅管理系统 - 数据库查询优化
-- 创建时间: 2026-05-12
-- 描述: 添加缺失的联合索引，优化高频查询
-- =========================================================

BEGIN;

-- =========================================================
-- 1. 优惠券系统索引优化
-- =========================================================

-- 用户优惠券表索引优化
CREATE INDEX IF NOT EXISTS idx_user_coupons_user_status_valid 
  ON user_coupons (user_id, status, valid_until);

CREATE INDEX IF NOT EXISTS idx_user_coupons_code_status 
  ON user_coupons (coupon_code, status);

CREATE INDEX IF NOT EXISTS idx_user_coupons_template_user 
  ON user_coupons (template_id, user_id);

CREATE INDEX IF NOT EXISTS idx_user_coupons_valid_until 
  ON user_coupons (valid_until) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_user_coupons_created_at 
  ON user_coupons (created_at);

-- 优惠券核销记录索引优化
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user_id 
  ON coupon_redemptions (user_id);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_template_id 
  ON coupon_redemptions (template_id);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_created_at 
  ON coupon_redemptions (created_at);

-- 优惠券模板索引优化
CREATE INDEX IF NOT EXISTS idx_coupon_templates_code_status 
  ON coupon_templates (code, is_active);

CREATE INDEX IF NOT EXISTS idx_coupon_templates_validity 
  ON coupon_templates (is_active) 
  INCLUDE (id, code, coupon_type, total_quantity, used_quantity);

-- 新增: 优惠券锁定记录表
CREATE TABLE IF NOT EXISTS coupon_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES user_coupons(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  order_id UUID,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  released_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coupon_locks_coupon_id 
  ON coupon_locks (coupon_id) WHERE released_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_coupon_locks_user_id 
  ON coupon_locks (user_id);

CREATE INDEX IF NOT EXISTS idx_coupon_locks_expires_at 
  ON coupon_locks (expires_at) WHERE released_at IS NULL;

-- 新增: 优惠券生命周期流水表
CREATE TABLE IF NOT EXISTS coupon_event_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID REFERENCES user_coupons(id) ON DELETE CASCADE,
  coupon_code VARCHAR(50),
  event_type VARCHAR(50) NOT NULL,
  event_data JSONB,
  user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coupon_event_logs_coupon_id 
  ON coupon_event_logs (coupon_id);

CREATE INDEX IF NOT EXISTS idx_coupon_event_logs_event_type 
  ON coupon_event_logs (event_type);

CREATE INDEX IF NOT EXISTS idx_coupon_event_logs_created_at 
  ON coupon_event_logs (created_at);

-- =========================================================
-- 2. 促销活动索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_promotions_status_time 
  ON promotions (status, start_time, end_time);

CREATE INDEX IF NOT EXISTS idx_promotions_code_status 
  ON promotions (code, status);

CREATE INDEX IF NOT EXISTS idx_promotions_active_time_range 
  ON promotions (status, start_time) 
  INCLUDE (id, end_time)
  WHERE status IN ('active', 'scheduled');

CREATE INDEX IF NOT EXISTS idx_promotion_rules_promotion_id 
  ON promotion_rules (promotion_id, rule_order);

CREATE INDEX IF NOT EXISTS idx_promotion_rules_type_config 
  ON promotion_rules (rule_type) 
  INCLUDE (rule_config, is_negative);

CREATE INDEX IF NOT EXISTS idx_promotion_participations_user_promotion 
  ON promotion_participations (user_id, promotion_id);

CREATE INDEX IF NOT EXISTS idx_promotion_participations_promotion_time 
  ON promotion_participations (promotion_id, created_at);

-- =========================================================
-- 3. 动态定价索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_type_active 
  ON dynamic_pricing_rules (rule_type, is_active, priority);

CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_target 
  ON dynamic_pricing_rules (is_active) 
  INCLUDE (id, target_plans, target_tiers) 
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_usage_pricing_tiers_rule_id 
  ON usage_pricing_tiers (rule_id, min_usage);

CREATE INDEX IF NOT EXISTS idx_long_term_discounts_plan_cycles 
  ON long_term_discounts (plan_id, min_cycles);

CREATE INDEX IF NOT EXISTS idx_loyalty_discounts_tier_months 
  ON loyalty_discounts (tier_id, min_months);

-- =========================================================
-- 4. 用户订阅表索引优化（高频查询）
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_status 
  ON user_subscriptions (user_id, status);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_user 
  ON user_subscriptions (plan_id, user_id);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_period_end 
  ON user_subscriptions (current_period_end) 
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_auto_renew 
  ON user_subscriptions (auto_renew, current_period_end) 
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_created_at 
  ON user_subscriptions (user_id, created_at DESC);

-- =========================================================
-- 5. 用户表索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_users_tier_active 
  ON users (tier_id, is_active);

CREATE INDEX IF NOT EXISTS idx_users_created_at_tier 
  ON users (created_at, tier_id);

-- =========================================================
-- 6. 升降级相关索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_upgrade_recommendations_user_display 
  ON upgrade_recommendations (user_id, display_count);

CREATE INDEX IF NOT EXISTS idx_upgrade_recommendations_click_rate 
  ON upgrade_recommendations (click_count, display_count) 
  WHERE display_count > 0;

CREATE INDEX IF NOT EXISTS idx_tier_change_calculations_user_created 
  ON tier_change_calculations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tier_change_calculations_type 
  ON tier_change_calculations (change_type, effective_strategy);

-- =========================================================
-- 7. 使用量统计索引优化
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_user_usage_stats_user_period 
  ON user_usage_stats (user_id, period_start, period_end);

CREATE INDEX IF NOT EXISTS idx_user_usage_stats_usage_amount 
  ON user_usage_stats (usage_amount) 
  INCLUDE (user_id);

COMMIT;

-- =========================================================
-- 查询性能分析建议
-- =========================================================

/*
-- 以下是需要优化的高频查询场景：

-- 场景 1: 查询用户当前订阅
-- 优化前: SELECT * FROM user_subscriptions WHERE user_id = ? AND status = 'active' LIMIT 1
-- 索引: idx_user_subscriptions_user_status (已创建)

-- 场景 2: 查询用户可用优惠券
-- 优化前: SELECT * FROM user_coupons WHERE user_id = ? AND status = 'active' AND valid_until > NOW()
-- 索引: idx_user_coupons_user_status_valid (已创建)

-- 场景 3: 查询当前可用促销活动
-- 优化前: SELECT * FROM promotions WHERE status = 'active' AND start_time <= NOW() AND end_time > NOW()
-- 索引: idx_promotions_active_time_range (已创建)

-- 场景 4: 检查用户是否已使用某活动
-- 优化前: SELECT COUNT(*) FROM promotion_participations WHERE user_id = ? AND promotion_id = ?
-- 索引: idx_promotion_participations_user_promotion (已创建)

-- 场景 5: 优惠券批量发放查询
-- 优化前: SELECT * FROM user_coupons WHERE template_id = ? AND user_id = ?
-- 索引: idx_user_coupons_template_user (已创建)

-- 场景 6: 自动续费任务查询
-- 优化前: SELECT * FROM user_subscriptions WHERE auto_renew = true AND current_period_end <= NOW()
-- 索引: idx_user_subscriptions_auto_renew (已创建)

-- 场景 7: 过期优惠券定时任务
-- 优化前: UPDATE user_coupons SET status = 'expired' WHERE status = 'active' AND valid_until < NOW()
-- 索引: idx_user_coupons_valid_until (已创建)

-- 场景 8: 促销活动自动启停
-- 优化前: UPDATE promotions SET status = 'active' WHERE status = 'scheduled' AND start_time <= NOW()
-- 索引: idx_promotions_status_time (已创建)
*/

-- =========================================================
-- 游标分页函数（替代 offset 分页）
-- =========================================================

-- 使用示例:
-- SELECT * FROM get_paginated_user_coupons('user-uuid', 20, NULL, 'active');
-- SELECT * FROM get_paginated_user_coupons('user-uuid', 20, 'last-cursor-value', 'active');

-- 游标分页函数 - 用户优惠券
CREATE OR REPLACE FUNCTION get_paginated_user_coupons(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 20,
  p_last_valid_until TIMESTAMPTZ DEFAULT NULL,
  p_last_id UUID DEFAULT NULL,
  p_status VARCHAR DEFAULT 'active'
) RETURNS TABLE (
  id UUID,
  coupon_code VARCHAR,
  status VARCHAR,
  valid_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  template_id UUID,
  has_more BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    uc.id,
    uc.coupon_code,
    uc.status,
    uc.valid_until,
    uc.created_at,
    uc.template_id,
    false::BOOLEAN as has_more
  FROM user_coupons uc
  WHERE 
    uc.user_id = p_user_id
    AND uc.status = p_status
    AND (
      p_last_valid_until IS NULL 
      OR p_last_id IS NULL
      OR (
        (uc.valid_until < p_last_valid_until)
        OR (uc.valid_until = p_last_valid_until AND uc.id > p_last_id)
      )
    )
  ORDER BY uc.valid_until DESC, uc.id DESC
  LIMIT p_limit + 1;
END;
$$ LANGUAGE plpgsql;

-- 游标分页函数 - 账单流水
CREATE OR REPLACE FUNCTION get_paginated_bills(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 20,
  p_last_created_at TIMESTAMPTZ DEFAULT NULL,
  p_last_id UUID DEFAULT NULL
) RETURNS TABLE (
  id UUID,
  amount NUMERIC,
  status VARCHAR,
  created_at TIMESTAMPTZ,
  has_more BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    b.id,
    b.amount,
    b.status,
    b.created_at,
    false::BOOLEAN as has_more
  FROM bills b
  WHERE 
    b.user_id = p_user_id
    AND (
      p_last_created_at IS NULL 
      OR p_last_id IS NULL
      OR (
        (b.created_at < p_last_created_at)
        OR (b.created_at = p_last_created_at AND b.id > p_last_id)
      )
    )
  ORDER BY b.created_at DESC, b.id DESC
  LIMIT p_limit + 1;
END;
$$ LANGUAGE plpgsql;
