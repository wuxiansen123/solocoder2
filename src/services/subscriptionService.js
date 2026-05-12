const moment = require('moment');
const { Op } = require('sequelize');
const {
  UserSubscription,
  SubscriptionPlan,
  MembershipTier,
  SubscriptionChange,
  User
} = require('../models');
const { cacheClient } = require('../config/redis');
const { publishToQueue, QUEUES } = require('../config/rabbitmq');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const PLAN_CACHE_KEY = 'plan:all';

const subscriptionService = {
  async getAllPlans(options = {}) {
    const { includeInactive = false, tierId } = options;
    const cacheKey = includeInactive ? `${PLAN_CACHE_KEY}:all` : `${PLAN_CACHE_KEY}:active`;
    
    if (!tierId) {
      const cached = await cacheClient.get(cacheKey);
      if (cached) return cached;
    }

    const where = includeInactive ? {} : { is_active: true };
    if (tierId) where.tier_id = tierId;

    const plans = await SubscriptionPlan.findAll({
      where,
      include: [{
        model: MembershipTier,
        as: 'tier'
      }],
      order: [['sort_order', 'ASC']]
    });

    const result = plans.map(this.formatPlan);
    
    if (!tierId) {
      await cacheClient.set(cacheKey, result, 1800);
    }
    
    return result;
  },

  async getPlanById(planId) {
    const cacheKey = `${PLAN_CACHE_KEY}:${planId}`;
    const cached = await cacheClient.get(cacheKey);
    if (cached) return cached;

    const plan = await SubscriptionPlan.findByPk(planId, {
      include: [{ model: MembershipTier, as: 'tier' }]
    });

    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    const result = this.formatPlan(plan);
    await cacheClient.set(cacheKey, result, 1800);
    
    return result;
  },

  async createPlan(planData) {
    const existingPlan = await SubscriptionPlan.findOne({
      where: { code: planData.code }
    });
    
    if (existingPlan) {
      throw new AppError('计划代码已存在', 409, 'PLAN_CODE_DUPLICATE');
    }

    const plan = await SubscriptionPlan.create(planData);
    await this.invalidatePlanCache();
    
    logger.info(`创建订阅计划: ${plan.code}`);
    return this.getPlanById(plan.id);
  },

  async updatePlan(planId, planData) {
    const plan = await SubscriptionPlan.findByPk(planId);
    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    await plan.update(planData);
    await this.invalidatePlanCache();
    
    logger.info(`更新订阅计划: ${plan.code}`);
    return this.getPlanById(planId);
  },

  async deletePlan(planId) {
    const plan = await SubscriptionPlan.findByPk(planId);
    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    const activeSubscriptions = await UserSubscription.count({
      where: {
        plan_id: planId,
        status: { [Op.in]: ['active', 'trialing', 'past_due'] }
      }
    });

    if (activeSubscriptions > 0) {
      throw new AppError('该计划下存在活跃订阅，无法删除', 400, 'PLAN_HAS_ACTIVE_SUBSCRIPTIONS');
    }

    await plan.update({ deleted_at: new Date(), is_active: false });
    await this.invalidatePlanCache();
    
    logger.info(`删除订阅计划: ${plan.code}`);
    return { success: true };
  },

  async getActiveSubscription(userId) {
    const subscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing', 'past_due'] }
      },
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ],
      order: [['created_at', 'DESC']]
    });

    return subscription ? this.formatSubscription(subscription) : null;
  },

  async getUserSubscriptions(userId, options = {}) {
    const { page = 1, limit = 20, status } = options;
    const offset = (page - 1) * limit;

    const where = { user_id: userId };
    if (status) where.status = status;

    const { count, rows } = await UserSubscription.findAndCountAll({
      where,
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      subscriptions: rows.map(this.formatSubscription),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getSubscriptionById(subscriptionId, userId) {
    const where = { id: subscriptionId };
    if (userId) where.user_id = userId;

    const subscription = await UserSubscription.findOne({
      where,
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' },
        { model: User, as: 'user', attributes: ['id', 'email', 'name'] }
      ]
    });

    if (!subscription) {
      throw new AppError('订阅不存在', 404, 'SUBSCRIPTION_NOT_FOUND');
    }

    return this.formatSubscription(subscription);
  },

  async createSubscription(userId, planId, options = {}) {
    const { quantity = 1, useTrial = true, metadata = {} } = options;

    const plan = await SubscriptionPlan.findByPk(planId);
    if (!plan || !plan.is_active) {
      throw new AppError('订阅计划无效或已停用', 400, 'PLAN_INACTIVE');
    }

    const activeSubscription = await this.getActiveSubscription(userId);
    if (activeSubscription) {
      throw new AppError('用户已有活跃订阅，请先取消或升级', 400, 'EXISTING_ACTIVE_SUBSCRIPTION');
    }

    const now = moment();
    let periodStart = now.toDate();
    let periodEnd;
    let status = 'pending';
    let trialStart = null;
    let trialEnd = null;

    if (useTrial && plan.has_trial && plan.trial_days > 0) {
      trialStart = now.toDate();
      trialEnd = now.add(plan.trial_days, 'days').toDate();
      periodStart = trialStart;
      periodEnd = moment(trialEnd).add(1, 'month').toDate();
      status = 'trialing';
    } else {
      periodEnd = this.calculateNextBillingDate(now, plan.billing_cycle, plan.billing_interval);
    }

    const subscription = await UserSubscription.create({
      user_id: userId,
      plan_id: planId,
      tier_id: plan.tier_id,
      status,
      quantity,
      current_period_start: periodStart,
      current_period_end: periodEnd,
      trial_start: trialStart,
      trial_end: trialEnd,
      next_billing_at: periodEnd,
      auto_renew: true
    });

    await SubscriptionChange.create({
      subscription_id: subscription.id,
      user_id: userId,
      change_type: 'new',
      new_plan_id: planId,
      new_tier_id: plan.tier_id,
      new_status: status,
      change_metadata: { quantity, useTrial, ...metadata },
      description: '创建新订阅'
    });

    await publishToQueue(QUEUES.BILLING, {
      type: 'subscription_created',
      subscriptionId: subscription.id,
      userId,
      planId,
      timestamp: Date.now()
    });

    logger.info(`创建订阅: userId=${userId}, planId=${planId}, subscriptionId=${subscription.id}`);
    
    return this.getSubscriptionById(subscription.id);
  },

  async cancelSubscription(subscriptionId, userId, options = {}) {
    const { reason, cancelAtPeriodEnd = true } = options;

    const subscription = await UserSubscription.findOne({
      where: { id: subscriptionId, user_id: userId }
    });

    if (!subscription) {
      throw new AppError('订阅不存在', 404, 'SUBSCRIPTION_NOT_FOUND');
    }

    if (subscription.status === 'cancelled' || subscription.status === 'expired') {
      throw new AppError('订阅已取消或已过期', 400, 'SUBSCRIPTION_ALREADY_CANCELLED');
    }

    const oldStatus = subscription.status;

    if (cancelAtPeriodEnd) {
      await subscription.update({
        cancel_at_period_end: true,
        cancelled_at: new Date(),
        cancellation_reason: reason
      });
    } else {
      await subscription.update({
        status: 'cancelled',
        cancelled_at: new Date(),
        cancellation_reason: reason,
        cancel_at_period_end: false
      });
    }

    await SubscriptionChange.create({
      subscription_id: subscription.id,
      user_id: userId,
      change_type: 'cancel',
      old_plan_id: subscription.plan_id,
      old_tier_id: subscription.tier_id,
      old_status: oldStatus,
      new_status: cancelAtPeriodEnd ? oldStatus : 'cancelled',
      change_metadata: { reason, cancelAtPeriodEnd },
      description: cancelAtPeriodEnd ? '订阅将在周期结束时取消' : '订阅已立即取消'
    });

    logger.info(`取消订阅: subscriptionId=${subscriptionId}, userId=${userId}`);
    
    return this.getSubscriptionById(subscriptionId);
  },

  async changeSubscriptionPlan(subscriptionId, userId, newPlanId) {
    const subscription = await UserSubscription.findOne({
      where: { id: subscriptionId, user_id: userId },
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ]
    });

    if (!subscription) {
      throw new AppError('订阅不存在', 404, 'SUBSCRIPTION_NOT_FOUND');
    }

    if (!['active', 'trialing'].includes(subscription.status)) {
      throw new AppError('只能修改活跃状态的订阅', 400, 'SUBSCRIPTION_NOT_ACTIVE');
    }

    const newPlan = await SubscriptionPlan.findByPk(newPlanId, {
      include: [{ model: MembershipTier, as: 'tier' }]
    });

    if (!newPlan || !newPlan.is_active) {
      throw new AppError('目标订阅计划无效或已停用', 400, 'TARGET_PLAN_INACTIVE');
    }

    const oldPlanId = subscription.plan_id;
    const oldTierId = subscription.tier_id;
    const changeType = newPlan.tier.display_order > subscription.tier.display_order 
      ? 'upgrade' 
      : newPlan.tier.display_order < subscription.tier.display_order
        ? 'downgrade'
        : null;

    if (!changeType) {
      throw new AppError('新旧计划等级相同，请选择不同等级的计划', 400, 'SAME_TIER_PLAN');
    }

    const now = moment();
    const prorationAmount = this.calculateProration(subscription, now);

    await subscription.update({
      plan_id: newPlanId,
      tier_id: newPlan.tier_id,
      current_period_start: now.toDate(),
      current_period_end: this.calculateNextBillingDate(now, newPlan.billing_cycle, newPlan.billing_interval)
    });

    await SubscriptionChange.create({
      subscription_id: subscription.id,
      user_id: userId,
      change_type: changeType,
      old_plan_id: oldPlanId,
      new_plan_id: newPlanId,
      old_tier_id: oldTierId,
      new_tier_id: newPlan.tier_id,
      old_status: subscription.status,
      new_status: subscription.status,
      change_metadata: { prorationAmount },
      description: `${changeType === 'upgrade' ? '升级' : '降级'}到 ${newPlan.name}`
    });

    await publishToQueue(QUEUES.BILLING, {
      type: 'subscription_changed',
      subscriptionId: subscription.id,
      userId,
      oldPlanId,
      newPlanId,
      changeType,
      prorationAmount,
      timestamp: Date.now()
    });

    logger.info(`${changeType}订阅: subscriptionId=${subscriptionId}, from ${oldPlanId} to ${newPlanId}`);
    
    return this.getSubscriptionById(subscriptionId);
  },

  async getSubscriptionChanges(subscriptionId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    const { count, rows } = await SubscriptionChange.findAndCountAll({
      where: { subscription_id: subscriptionId },
      include: [
        { model: SubscriptionPlan, as: 'old_plan', foreignKey: 'old_plan_id', attributes: ['id', 'code', 'name'] },
        { model: SubscriptionPlan, as: 'new_plan', foreignKey: 'new_plan_id', attributes: ['id', 'code', 'name'] }
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      changes: rows.map(this.formatChange),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  calculateNextBillingDate(startDate, billingCycle, interval = 1) {
    const date = moment(startDate);
    
    switch (billingCycle) {
      case 'monthly':
        return date.add(interval, 'months').toDate();
      case 'quarterly':
        return date.add(interval * 3, 'months').toDate();
      case 'yearly':
        return date.add(interval, 'years').toDate();
      default:
        return date.add(1, 'month').toDate();
    }
  },

  calculateProration(subscription, now) {
    const periodStart = moment(subscription.current_period_start);
    const periodEnd = moment(subscription.current_period_end);
    const totalDays = periodEnd.diff(periodStart, 'days');
    const usedDays = now.diff(periodStart, 'days');
    const remainingDays = Math.max(0, totalDays - usedDays);
    
    return (remainingDays / totalDays) * parseFloat(subscription.plan?.base_price || 0);
  },

  async invalidatePlanCache() {
    const keys = await cacheClient.keys(`${PLAN_CACHE_KEY}*`);
    for (const key of keys) {
      await cacheClient.del(key.replace(cacheClient.prefix, ''));
    }
  },

  formatPlan(plan) {
    const json = plan.toJSON();
    return {
      id: json.id,
      tierId: json.tier_id,
      tierName: json.tier?.name,
      tierCode: json.tier?.code,
      code: json.code,
      name: json.name,
      description: json.description,
      billingCycle: json.billing_cycle,
      billingInterval: json.billing_interval,
      basePrice: parseFloat(json.base_price),
      currency: json.currency,
      pricingStrategy: json.pricing_strategy,
      isActive: json.is_active,
      hasTrial: json.has_trial,
      trialDays: json.trial_days,
      isVisible: json.is_visible,
      sortOrder: json.sort_order,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  },

  formatSubscription(subscription) {
    const json = subscription.toJSON();
    return {
      id: json.id,
      userId: json.user_id,
      userEmail: json.user?.email,
      userName: json.user?.name,
      planId: json.plan_id,
      planName: json.plan?.name,
      planCode: json.plan?.code,
      tierId: json.tier_id,
      tierName: json.tier?.name,
      tierCode: json.tier?.code,
      status: json.status,
      quantity: json.quantity,
      currentPeriodStart: json.current_period_start,
      currentPeriodEnd: json.current_period_end,
      trialStart: json.trial_start,
      trialEnd: json.trial_end,
      cancelAtPeriodEnd: json.cancel_at_period_end,
      cancelledAt: json.cancelled_at,
      cancellationReason: json.cancellation_reason,
      nextBillingAt: json.next_billing_at,
      autoRenew: json.auto_renew,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  },

  formatChange(change) {
    const json = change.toJSON();
    return {
      id: json.id,
      subscriptionId: json.subscription_id,
      changeType: json.change_type,
      oldPlan: json.old_plan ? { id: json.old_plan.id, name: json.old_plan.name } : null,
      newPlan: json.new_plan ? { id: json.new_plan.id, name: json.new_plan.name } : null,
      oldStatus: json.old_status,
      newStatus: json.new_status,
      description: json.description,
      metadata: json.change_metadata,
      createdAt: json.created_at
    };
  }
};

module.exports = subscriptionService;
