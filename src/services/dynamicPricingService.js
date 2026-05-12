const { Op } = require('sequelize');
const { 
  DynamicPricingRule,
  UserSubscription,
  SubscriptionPlan,
  MembershipTier,
  User
} = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const dynamicPricingService = {
  async getAllRules(options = {}) {
    const { page = 1, limit = 20, ruleType, isActive } = options;
    const offset = (page - 1) * limit;
    const where = {};
    
    if (ruleType) where.rule_type = ruleType;
    if (isActive !== undefined) where.is_active = isActive;

    const { count, rows } = await DynamicPricingRule.findAndCountAll({
      where,
      limit,
      offset,
      order: [['priority', 'DESC'], ['created_at', 'DESC']]
    });

    return {
      rules: rows.map(this.formatRule),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getRuleById(ruleId) {
    const rule = await DynamicPricingRule.findByPk(ruleId);
    if (!rule) {
      throw new AppError('定价规则不存在', 404, 'PRICING_RULE_NOT_FOUND');
    }
    return this.formatRule(rule);
  },

  async createRule(ruleData, createdBy) {
    const rule = await DynamicPricingRule.create({
      ...ruleData,
      created_by: createdBy
    });

    logger.info(`创建动态定价规则: ${rule.name}, 类型: ${rule.rule_type}`);
    return this.formatRule(rule);
  },

  async updateRule(ruleId, ruleData) {
    const rule = await DynamicPricingRule.findByPk(ruleId);
    if (!rule) {
      throw new AppError('定价规则不存在', 404, 'PRICING_RULE_NOT_FOUND');
    }

    await rule.update(ruleData);

    logger.info(`更新动态定价规则: ${rule.name}`);
    return this.formatRule(rule);
  },

  async toggleRuleStatus(ruleId, isActive) {
    const rule = await DynamicPricingRule.findByPk(ruleId);
    if (!rule) {
      throw new AppError('定价规则不存在', 404, 'PRICING_RULE_NOT_FOUND');
    }

    await rule.update({ is_active: isActive });

    logger.info(`${isActive ? '激活' : '停用'}动态定价规则: ${rule.name}`);
    return { success: true, isActive };
  },

  async deleteRule(ruleId) {
    const rule = await DynamicPricingRule.findByPk(ruleId);
    if (!rule) {
      throw new AppError('定价规则不存在', 404, 'PRICING_RULE_NOT_FOUND');
    }

    await rule.destroy();

    logger.info(`删除动态定价规则: ${rule.name}`);
    return { success: true };
  },

  async calculatePrice(planId, userId, options = {}) {
    const { billingCycles = 1, usageMetrics = {}, isRenewal = false } = options;
    
    const plan = await SubscriptionPlan.findByPk(planId, {
      include: [{ model: MembershipTier, as: 'tier' }]
    });

    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    const basePrice = parseFloat(plan.base_price || 0);
    const adjustments = [];
    let finalPrice = basePrice * billingCycles;

    const activeRules = await DynamicPricingRule.findAll({
      where: { is_active: true },
      order: [['priority', 'DESC']]
    });

    for (const rule of activeRules) {
      const adjustment = await this.evaluateRule(rule, userId, plan, {
        billingCycles,
        usageMetrics,
        isRenewal
      });

      if (adjustment) {
        adjustments.push(adjustment);
      }
    }

    const sortedAdjustments = this.sortAdjustments(adjustments);
    
    for (const adj of sortedAdjustments) {
      finalPrice = this.applyAdjustment(finalPrice, adj);
    }

    finalPrice = Math.max(0, parseFloat(finalPrice.toFixed(2)));

    return {
      planId,
      planName: plan.name,
      tierName: plan.tier?.name,
      basePrice: basePrice * billingCycles,
      billingCycles,
      finalPrice,
      totalDiscount: parseFloat((basePrice * billingCycles - finalPrice).toFixed(2)),
      adjustments: sortedAdjustments.map(a => ({
        type: a.type,
        ruleName: a.ruleName,
        description: a.description,
        discount: a.discount || 0,
        percentage: a.percentage || 0
      }))
    };
  },

  async evaluateRule(rule, userId, plan, options) {
    const { billingCycles, usageMetrics, isRenewal } = options;
    const conditions = rule.conditions || {};
    const adjustments = rule.adjustments || {};

    if (rule.target_plans && rule.target_plans.length > 0) {
      if (!rule.target_plans.includes(plan.id) && !rule.target_plans.includes(plan.code)) {
        return null;
      }
    }

    if (rule.target_tiers && rule.target_tiers.length > 0) {
      if (!rule.target_tiers.includes(plan.tier_id) && plan.tier && !rule.target_tiers.includes(plan.tier.code)) {
        return null;
      }
    }

    const now = new Date();
    if (rule.effective_from && now < rule.effective_from) {
      return null;
    }
    if (rule.effective_until && now >= rule.effective_until) {
      return null;
    }

    let isEligible = false;
    let discount = 0;
    let percentage = 0;
    let description = '';

    switch (rule.rule_type) {
      case 'long_term_discount':
        const longTermResult = this.evaluateLongTermDiscount(rule, billingCycles, conditions, adjustments);
        if (longTermResult) {
          isEligible = true;
          discount = longTermResult.discount;
          percentage = longTermResult.percentage;
          description = longTermResult.description;
        }
        break;

      case 'loyalty_discount':
        const loyaltyResult = await this.evaluateLoyaltyDiscount(rule, userId, isRenewal, conditions, adjustments);
        if (loyaltyResult) {
          isEligible = true;
          discount = loyaltyResult.discount;
          percentage = loyaltyResult.percentage;
          description = loyaltyResult.description;
        }
        break;

      case 'usage_based':
        const usageResult = this.evaluateUsageBasedPricing(rule, usageMetrics, conditions, adjustments);
        if (usageResult) {
          isEligible = true;
          discount = usageResult.discount;
          percentage = usageResult.percentage;
          description = usageResult.description;
        }
        break;

      case 'time_based':
        const timeResult = this.evaluateTimeBasedPricing(rule, conditions, adjustments);
        if (timeResult) {
          isEligible = true;
          discount = timeResult.discount;
          percentage = timeResult.percentage;
          description = timeResult.description;
        }
        break;

      default:
        return null;
    }

    if (isEligible) {
      return {
        type: rule.rule_type,
        ruleId: rule.id,
        ruleName: rule.name,
        priority: rule.priority,
        discount,
        percentage,
        description,
        isFixed: discount > 0 && percentage === 0
      };
    }

    return null;
  },

  evaluateLongTermDiscount(rule, billingCycles, conditions, adjustments) {
    const minCycles = conditions.minBillingCycles || adjustments.billing_cycles || 3;
    
    if (billingCycles < minCycles) {
      return null;
    }

    const tieredDiscounts = conditions.tieredDiscounts || [
      { cycles: 3, percentage: 5 },
      { cycles: 6, percentage: 10 },
      { cycles: 12, percentage: 17 }
    ];

    let discountPercentage = 0;
    for (const tier of tieredDiscounts) {
      if (billingCycles >= tier.cycles) {
        discountPercentage = tier.percentage;
      }
    }

    if (discountPercentage <= 0) {
      return null;
    }

    return {
      percentage: discountPercentage,
      discount: 0,
      description: `订阅${billingCycles}个月，享受${discountPercentage}%优惠`
    };
  },

  async evaluateLoyaltyDiscount(rule, userId, isRenewal, conditions, adjustments) {
    if (!isRenewal) {
      return null;
    }

    const minMonths = conditions.minMonths || 6;
    const discountPercentage = conditions.discountPercentage || adjustments.discount_percentage || 5;

    const subscriptionAge = await this.getUserSubscriptionAge(userId);
    
    if (subscriptionAge < minMonths) {
      return null;
    }

    const loyaltyTiers = conditions.loyaltyTiers || [
      { months: 6, percentage: 5 },
      { months: 12, percentage: 8 },
      { months: 24, percentage: 10 }
    ];

    let actualDiscount = 0;
    for (const tier of loyaltyTiers) {
      if (subscriptionAge >= tier.months) {
        actualDiscount = tier.percentage;
      }
    }

    if (actualDiscount <= 0) {
      return null;
    }

    return {
      percentage: actualDiscount,
      discount: 0,
      description: `订阅满${subscriptionAge}个月，续费享${actualDiscount}%老用户折扣`
    };
  },

  evaluateUsageBasedPricing(rule, usageMetrics, conditions, adjustments) {
    const usageLevel = usageMetrics.level || 'low';
    
    const usageThresholds = conditions.thresholds || {
      high: { surcharge: 20 },
      medium: { surcharge: 0 },
      low: { discount: 10 }
    };

    const tierConfig = usageThresholds[usageLevel];
    if (!tierConfig) {
      return null;
    }

    if (tierConfig.discount) {
      return {
        percentage: tierConfig.discount,
        discount: 0,
        description: `低用量用户享${tierConfig.discount}%优惠`
      };
    }

    if (tierConfig.surcharge) {
      return {
        percentage: -tierConfig.surcharge,
        discount: 0,
        description: `高用量需额外${tierConfig.surcharge}%费用`
      };
    }

    return null;
  },

  evaluateTimeBasedPricing(rule, conditions, adjustments) {
    const now = new Date();
    const currentDay = now.getDay();
    const currentHour = now.getHours();

    if (conditions.days && conditions.days.length > 0) {
      if (!conditions.days.includes(currentDay)) {
        return null;
      }
    }

    if (conditions.hours) {
      if (currentHour < conditions.hours.start || currentHour >= conditions.hours.end) {
        return null;
      }
    }

    const percentage = conditions.discountPercentage || adjustments.discount_percentage || 0;
    if (percentage <= 0) {
      return null;
    }

    return {
      percentage,
      discount: 0,
      description: `限时${percentage}%优惠`
    };
  },

  async getUserSubscriptionAge(userId) {
    const oldestSubscription = await UserSubscription.findOne({
      where: { user_id: userId },
      order: [['created_at', 'ASC']]
    });

    if (!oldestSubscription) {
      return 0;
    }

    const now = new Date();
    const created = new Date(oldestSubscription.created_at);
    const ageInMonths = (now - created) / (1000 * 60 * 60 * 24 * 30);
    
    return Math.floor(ageInMonths);
  },

  sortAdjustments(adjustments) {
    return adjustments.sort((a, b) => {
      if (a.priority !== undefined && b.priority !== undefined) {
        return b.priority - a.priority;
      }
      if (a.type === 'long_term_discount') return -1;
      if (b.type === 'long_term_discount') return 1;
      if (a.type === 'loyalty_discount') return -1;
      if (b.type === 'loyalty_discount') return 1;
      return 0;
    });
  },

  applyAdjustment(currentPrice, adjustment) {
    if (adjustment.isFixed) {
      return currentPrice - adjustment.discount;
    } else if (adjustment.percentage > 0) {
      return currentPrice * (1 - adjustment.percentage / 100);
    } else if (adjustment.percentage < 0) {
      return currentPrice * (1 + Math.abs(adjustment.percentage) / 100);
    }
    return currentPrice;
  },

  async calculateRenewalPrice(subscriptionId, options = {}) {
    const { billingCycles = 1 } = options;
    
    const subscription = await UserSubscription.findByPk(subscriptionId, {
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ]
    });

    if (!subscription) {
      throw new AppError('订阅不存在', 404, 'SUBSCRIPTION_NOT_FOUND');
    }

    return this.calculatePrice(subscription.plan_id, subscription.user_id, {
      billingCycles,
      isRenewal: true
    });
  },

  async getLongTermDiscountTiers(planId) {
    const plan = await SubscriptionPlan.findByPk(planId);
    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    const basePrice = parseFloat(plan.base_price || 0);

    const tiers = [
      { billingCycles: 1, label: '按月付费', discount: 0, finalPrice: basePrice },
      { billingCycles: 3, label: '按季付费', discount: 10, finalPrice: basePrice * 3 * 0.9 },
      { billingCycles: 6, label: '半年付费', discount: 15, finalPrice: basePrice * 6 * 0.85 },
      { billingCycles: 12, label: '按年付费', discount: 17, finalPrice: basePrice * 12 * 0.83 }
    ];

    return tiers.map(tier => ({
      ...tier,
      finalPrice: parseFloat(tier.finalPrice.toFixed(2)),
      savings: parseFloat((basePrice * tier.billingCycles - tier.finalPrice).toFixed(2)),
      monthlyEquivalent: parseFloat((tier.finalPrice / tier.billingCycles).toFixed(2))
    }));
  },

  async getLoyaltyDiscountInfo(userId) {
    const subscriptionAge = await this.getUserSubscriptionAge(userId);
    
    const tiers = [
      { minMonths: 0, maxMonths: 6, discount: 0, label: '新用户' },
      { minMonths: 6, maxMonths: 12, discount: 5, label: '老用户' },
      { minMonths: 12, maxMonths: 24, discount: 8, label: '忠实用户' },
      { minMonths: 24, maxMonths: Infinity, discount: 10, label: '尊享用户' }
    ];

    let currentTier = tiers[0];
    for (const tier of tiers) {
      if (subscriptionAge >= tier.minMonths && subscriptionAge < (tier.maxMonths || Infinity)) {
        currentTier = tier;
        break;
      }
    }

    const nextTier = tiers.find(t => t.minMonths > currentTier.minMonths);
    const monthsToNext = nextTier ? nextTier.minMonths - subscriptionAge : 0;

    return {
      subscriptionAgeMonths: subscriptionAge,
      currentTier: {
        label: currentTier.label,
        discount: currentTier.discount,
        minMonths: currentTier.minMonths
      },
      nextTier: nextTier ? {
        label: nextTier.label,
        discount: nextTier.discount,
        minMonths: nextTier.minMonths,
        monthsToReach: monthsToNext
      } : null,
      allTiers: tiers
    };
  },

  async getPricingPreview(planId, userId, options = {}) {
    const { billingCyclesOptions = [1, 3, 6, 12], isRenewal = false } = options;

    const results = [];

    for (const cycles of billingCyclesOptions) {
      const price = await this.calculatePrice(planId, userId, {
        billingCycles: cycles,
        isRenewal
      });
      results.push(price);
    }

    const loyaltyInfo = isRenewal ? await this.getLoyaltyDiscountInfo(userId) : null;

    return {
      pricingOptions: results,
      loyaltyDiscount: loyaltyInfo,
      recommendedOption: this.getRecommendedOption(results)
    };
  },

  getRecommendedOption(options) {
    const withDiscounts = options.filter(o => o.totalDiscount > 0);
    
    if (withDiscounts.length === 0) {
      return options[0];
    }

    return withDiscounts.reduce((best, current) => {
      const bestSavingsRate = best.totalDiscount / best.basePrice;
      const currentSavingsRate = current.totalDiscount / current.basePrice;
      return currentSavingsRate > bestSavingsRate ? current : best;
    });
  },

  async getPricingStats() {
    const activeRules = await DynamicPricingRule.count({ where: { is_active: true } });
    const totalRules = await DynamicPricingRule.count();

    const ruleTypes = await DynamicPricingRule.findAll({
      attributes: ['rule_type', 'is_active', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['rule_type', 'is_active']
    });

    return {
      totalRules,
      activeRules,
      inactiveRules: totalRules - activeRules,
      byType: ruleTypes.map(r => ({
        type: r.rule_type,
        active: r.is_active,
        count: parseInt(r.get('count'), 10)
      }))
    };
  },

  formatRule(rule) {
    const json = rule.toJSON ? rule.toJSON() : rule;
    return {
      id: json.id,
      name: json.name,
      description: json.description,
      ruleType: json.rule_type,
      isActive: json.is_active,
      priority: json.priority,
      conditions: json.conditions,
      adjustments: json.adjustments,
      targetPlans: json.target_plans,
      targetTiers: json.target_tiers,
      effectiveFrom: json.effective_from,
      effectiveUntil: json.effective_until,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  }
};

module.exports = dynamicPricingService;
