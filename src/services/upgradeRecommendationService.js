const { Op } = require('sequelize');
const { 
  UpgradeRecommendation, 
  TierChangeCalculation,
  UserSubscription, 
  SubscriptionPlan,
  MembershipTier,
  User,
  SubscriptionChange
} = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const upgradeRecommendationService = {
  async calculateTierChange(userId, newPlanId, options = {}) {
    const { effectiveStrategy = 'immediate', includeDataRetention = true } = options;
    
    const currentSubscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing'] }
      },
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ]
    });

    if (!currentSubscription) {
      throw new AppError('用户没有活跃订阅', 400, 'NO_ACTIVE_SUBSCRIPTION');
    }

    const newPlan = await SubscriptionPlan.findByPk(newPlanId, {
      include: [{ model: MembershipTier, as: 'tier' }]
    });

    if (!newPlan) {
      throw new AppError('目标订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    if (!newPlan.is_active) {
      throw new AppError('目标订阅计划已停用', 400, 'PLAN_INACTIVE');
    }

    const isUpgrade = this.isUpgrade(currentSubscription.tier, newPlan.tier);
    const changeType = isUpgrade ? 'upgrade' : 'downgrade';

    const calculation = await this.calculateProration(
      currentSubscription,
      newPlan,
      effectiveStrategy
    );

    const dataRetentionStrategy = includeDataRetention 
      ? await this.determineDataRetentionStrategy(currentSubscription.tier, newPlan.tier)
      : null;

    const calculationRecord = await TierChangeCalculation.create({
      user_id: userId,
      subscription_id: currentSubscription.id,
      old_plan_id: currentSubscription.plan_id,
      new_plan_id: newPlanId,
      change_type: changeType,
      effective_strategy: effectiveStrategy,
      proration_amount: calculation.prorationAmount,
      refund_amount: calculation.refundAmount,
      additional_charge: calculation.additionalCharge,
      total_amount: calculation.totalAmount,
      calculation_details: {
        oldPlan: {
          id: currentSubscription.plan_id,
          name: currentSubscription.plan?.name,
          price: currentSubscription.plan?.base_price
        },
        newPlan: {
          id: newPlan.id,
          name: newPlan.name,
          price: newPlan.base_price
        },
        currentPeriod: {
          start: currentSubscription.current_period_start,
          end: currentSubscription.current_period_end
        },
        proration: calculation.prorationDetails
      },
      data_retention_strategy: dataRetentionStrategy?.strategy
    });

    return {
      calculationId: calculationRecord.id,
      changeType,
      effectiveStrategy,
      oldPlan: {
        id: currentSubscription.plan_id,
        name: currentSubscription.plan?.name,
        price: currentSubscription.plan?.base_price
      },
      newPlan: {
        id: newPlan.id,
        name: newPlan.name,
        price: newPlan.base_price
      },
      currentPeriod: {
        start: currentSubscription.current_period_start,
        end: currentSubscription.current_period_end,
        daysElapsed: calculation.daysElapsed,
        daysRemaining: calculation.daysRemaining,
        usagePercentage: calculation.usagePercentage
      },
      financial: {
        prorationAmount: calculation.prorationAmount,
        refundAmount: calculation.refundAmount,
        additionalCharge: calculation.additionalCharge,
        totalAmount: calculation.totalAmount,
        prorationDetails: calculation.prorationDetails
      },
      dataRetention: dataRetentionStrategy
    };
  },

  isUpgrade(oldTier, newTier) {
    if (!oldTier || !newTier) return true;
    const oldOrder = oldTier.display_order || 0;
    const newOrder = newTier.display_order || 0;
    return newOrder > oldOrder;
  },

  async calculateProration(currentSubscription, newPlan, effectiveStrategy) {
    const now = new Date();
    const periodStart = new Date(currentSubscription.current_period_start);
    const periodEnd = new Date(currentSubscription.current_period_end);
    
    const totalDays = Math.ceil((periodEnd - periodStart) / (1000 * 60 * 60 * 24));
    const daysElapsed = Math.floor((now - periodStart) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(0, totalDays - daysElapsed);
    const usagePercentage = totalDays > 0 ? (daysElapsed / totalDays * 100) : 0;

    const oldPlanPrice = parseFloat(currentSubscription.plan?.base_price || 0);
    const newPlanPrice = parseFloat(newPlan.base_price || 0);

    let prorationAmount = 0;
    let refundAmount = 0;
    let additionalCharge = 0;
    let totalAmount = 0;
    const prorationDetails = [];

    if (effectiveStrategy === 'immediate') {
      const dailyOldPrice = oldPlanPrice / (totalDays || 30);
      const dailyNewPrice = newPlanPrice / (totalDays || 30);

      const oldPlanUsed = dailyOldPrice * daysElapsed;
      const oldPlanRemaining = oldPlanPrice - oldPlanUsed;
      
      const newPlanRemaining = dailyNewPrice * daysRemaining;

      prorationDetails.push({
        description: '当前周期已使用天数费用',
        amount: oldPlanUsed.toFixed(2)
      });
      prorationDetails.push({
        description: '当前周期剩余天数按旧计划计算',
        amount: oldPlanRemaining.toFixed(2)
      });
      prorationDetails.push({
        description: '当前周期剩余天数按新计划计算',
        amount: newPlanRemaining.toFixed(2)
      });

      const priceDiff = newPlanRemaining - oldPlanRemaining;

      if (priceDiff > 0) {
        additionalCharge = priceDiff;
        prorationAmount = 0;
      } else {
        refundAmount = Math.abs(priceDiff);
        prorationAmount = refundAmount;
      }

      totalAmount = additionalCharge;
    } else {
      totalAmount = newPlanPrice;
      prorationDetails.push({
        description: '下一周期新计划费用',
        amount: newPlanPrice.toFixed(2)
      });
    }

    return {
      daysElapsed,
      daysRemaining,
      usagePercentage: usagePercentage.toFixed(2),
      prorationAmount: Number(prorationAmount.toFixed(2)),
      refundAmount: Number(refundAmount.toFixed(2)),
      additionalCharge: Number(additionalCharge.toFixed(2)),
      totalAmount: Number(totalAmount.toFixed(2)),
      prorationDetails
    };
  },

  async determineDataRetentionStrategy(oldTier, newTier) {
    if (!oldTier || !newTier) {
      return { strategy: 'unlimited', description: '无限制保留' };
    }

    const oldOrder = oldTier.display_order || 0;
    const newOrder = newTier.display_order || 0;

    if (newOrder >= oldOrder) {
      return {
        strategy: 'unlimited',
        description: '升级时保留所有数据',
        impact: '无数据限制变化'
      };
    }

    return {
      strategy: 'readonly',
      description: '降级后超出限额的数据设为只读',
      impact: '超出新等级配额的数据将变为只读，30天后可选择归档或删除',
      options: [
        {
          strategy: 'readonly',
          label: '设为只读（推荐）',
          description: '超出限额的数据设为只读，可随时升级恢复'
        },
        {
          strategy: 'archived',
          label: '归档存储',
          description: '超出限额的数据归档到冷存储，可付费恢复'
        },
        {
          strategy: 'deleted',
          label: '立即删除',
          description: '超出限额的数据立即删除，不可恢复'
        }
      ]
    };
  },

  async generateRecommendations(userId, options = {}) {
    const { limit = 3, includeDowngrades = false } = options;
    
    const currentSubscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing'] }
      },
      include: [
        { model: SubscriptionPlan, as: 'plan' },
        { model: MembershipTier, as: 'tier' }
      ]
    });

    if (!currentSubscription) {
      const availablePlans = await this.getAvailablePlansForNewUser();
      return {
        currentSubscription: null,
        recommendations: availablePlans.slice(0, limit)
      };
    }

    const usageMetrics = await this.getUserUsageMetrics(userId);
    const upgradePlans = await this.getUpgradeCandidatePlans(currentSubscription.tier?.id);
    const downgradePlans = includeDowngrades 
      ? await this.getDowngradeCandidatePlans(currentSubscription.tier?.id)
      : [];

    const recommendations = [];

    for (const plan of upgradePlans) {
      const recommendation = await this.generateUpgradeRecommendation(
        currentSubscription,
        plan,
        usageMetrics
      );
      if (recommendation) {
        recommendations.push(recommendation);
      }
    }

    for (const plan of downgradePlans) {
      const recommendation = await this.generateDowngradeRecommendation(
        currentSubscription,
        plan,
        usageMetrics
      );
      if (recommendation) {
        recommendations.push(recommendation);
      }
    }

    recommendations.sort((a, b) => b.score - a.score);
    const topRecommendations = recommendations.slice(0, limit);

    await this.saveRecommendations(userId, currentSubscription.id, topRecommendations);

    return {
      currentSubscription: {
        id: currentSubscription.id,
        planId: currentSubscription.plan_id,
        planName: currentSubscription.plan?.name,
        tierId: currentSubscription.tier_id,
        tierName: currentSubscription.tier?.name,
        status: currentSubscription.status
      },
      usageMetrics,
      recommendations: topRecommendations
    };
  },

  async getUserUsageMetrics(userId) {
    const now = new Date();
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const subscriptions = await UserSubscription.count({ where: { user_id: userId } });
    
    const activeSubscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing'] }
      }
    });

    const subscriptionAge = activeSubscription 
      ? Math.floor((now - new Date(activeSubscription.created_at)) / (1000 * 60 * 60 * 24 * 30))
      : 0;

    const recentChanges = await SubscriptionChange.count({
      where: {
        user_id: userId,
        created_at: { [Op.gte]: oneMonthAgo }
      }
    });

    return {
      subscriptionAgeMonths: subscriptionAge,
      totalSubscriptions: subscriptions,
      recentChanges: recentChanges,
      estimatedUsageLevel: this.estimateUsageLevel(subscriptionAge, recentChanges)
    };
  },

  estimateUsageLevel(subscriptionAge, recentChanges) {
    if (subscriptionAge >= 6 && recentChanges === 0) {
      return 'high';
    }
    if (subscriptionAge >= 3) {
      return 'medium';
    }
    return 'low';
  },

  async getUpgradeCandidatePlans(currentTierId) {
    const allPlans = await SubscriptionPlan.findAll({
      where: { is_active: true },
      include: [{ model: MembershipTier, as: 'tier' }],
      order: [['base_price', 'ASC']]
    });

    if (!currentTierId) {
      return allPlans;
    }

    const currentTier = await MembershipTier.findByPk(currentTierId);
    const currentOrder = currentTier?.display_order || 0;

    return allPlans.filter(plan => 
      plan.tier && (plan.tier.display_order || 0) > currentOrder
    );
  },

  async getDowngradeCandidatePlans(currentTierId) {
    if (!currentTierId) return [];

    const currentTier = await MembershipTier.findByPk(currentTierId);
    const currentOrder = currentTier?.display_order || 0;

    return await SubscriptionPlan.findAll({
      where: { is_active: true },
      include: [{ model: MembershipTier, as: 'tier' }],
      order: [['base_price', 'DESC']]
    });
  },

  async getAvailablePlansForNewUser() {
    const plans = await SubscriptionPlan.findAll({
      where: { is_active: true, is_visible: true },
      include: [{ model: MembershipTier, as: 'tier' }],
      order: [['sort_order', 'ASC']]
    });

    return plans.map(plan => ({
      type: 'recommend',
      planId: plan.id,
      planName: plan.name,
      planCode: plan.code,
      tierId: plan.tier_id,
      tierName: plan.tier?.name,
      price: plan.base_price,
      billingCycle: plan.billing_cycle,
      score: 0,
      reasons: ['适合新用户开始使用'],
      benefits: plan.trial_days ? `含${plan.trial_days}天免费试用` : '立即订阅'
    }));
  },

  async generateUpgradeRecommendation(currentSubscription, plan, usageMetrics) {
    const oldPrice = parseFloat(currentSubscription.plan?.base_price || 0);
    const newPrice = parseFloat(plan.base_price || 0);
    const priceDiff = newPrice - oldPrice;

    if (priceDiff <= 0) return null;

    const score = this.calculateUpgradeScore(priceDiff, oldPrice, usageMetrics);

    const reasons = [];
    if (usageMetrics.estimatedUsageLevel === 'high') {
      reasons.push('您的使用量较高，升级后可获得更多资源');
    }
    if (usageMetrics.subscriptionAgeMonths >= 3) {
      reasons.push('您是忠实用户，升级可享受更多权益');
    }
    reasons.push(`每月仅需额外支付 ${priceDiff.toFixed(2)} 元`);

    const expectedBenefits = await this.getPlanBenefitsSummary(plan);

    return {
      type: 'upgrade',
      planId: plan.id,
      planName: plan.name,
      planCode: plan.code,
      tierId: plan.tier_id,
      tierName: plan.tier?.name,
      currentPrice: oldPrice,
      newPrice: newPrice,
      priceDiff,
      score,
      reasons,
      expectedBenefits,
      billingCycle: plan.billing_cycle
    };
  },

  async generateDowngradeRecommendation(currentSubscription, plan, usageMetrics) {
    const oldPrice = parseFloat(currentSubscription.plan?.base_price || 0);
    const newPrice = parseFloat(plan.base_price || 0);
    const savings = oldPrice - newPrice;

    if (savings <= 0 || usageMetrics.estimatedUsageLevel === 'high') return null;

    const score = this.calculateDowngradeScore(savings, oldPrice, usageMetrics);

    return {
      type: 'downgrade',
      planId: plan.id,
      planName: plan.name,
      planCode: plan.code,
      tierId: plan.tier_id,
      tierName: plan.tier?.name,
      currentPrice: oldPrice,
      newPrice: newPrice,
      savings,
      score,
      reasons: [
        `每月可节省 ${savings.toFixed(2)} 元`,
        '您的使用量较低，降级不影响日常使用'
      ],
      considerations: [
        '部分高级功能可能无法使用',
        '存储容量可能减少'
      ],
      billingCycle: plan.billing_cycle
    };
  },

  calculateUpgradeScore(priceDiff, oldPrice, usageMetrics) {
    let score = 0;
    const percentage = priceDiff / oldPrice;

    if (percentage <= 0.2) score += 50;
    else if (percentage <= 0.5) score += 30;
    else score += 10;

    if (usageMetrics.estimatedUsageLevel === 'high') score += 30;
    else if (usageMetrics.estimatedUsageLevel === 'medium') score += 20;
    else score += 10;

    if (usageMetrics.subscriptionAgeMonths >= 6) score += 20;
    else if (usageMetrics.subscriptionAgeMonths >= 3) score += 10;

    return score;
  },

  calculateDowngradeScore(savings, oldPrice, usageMetrics) {
    let score = 0;
    const percentage = savings / oldPrice;

    if (percentage >= 0.3) score += 50;
    else if (percentage >= 0.1) score += 30;
    else score += 10;

    if (usageMetrics.estimatedUsageLevel === 'low') score += 40;
    else if (usageMetrics.estimatedUsageLevel === 'medium') score += 20;

    if (usageMetrics.recentChanges === 0) score += 10;

    return score;
  },

  async getPlanBenefitsSummary(plan) {
    const benefits = [];
    const tier = plan.tier;

    if (tier) {
      benefits.push(`会员等级: ${tier.name}`);
    }
    if (plan.billing_cycle === 'yearly') {
      benefits.push('年付套餐，享长期折扣');
    }
    benefits.push('更多功能和资源');

    return benefits;
  },

  async saveRecommendations(userId, subscriptionId, recommendations) {
    for (const rec of recommendations) {
      await UpgradeRecommendation.create({
        user_id: userId,
        current_subscription_id: subscriptionId,
        recommended_plan_id: rec.planId,
        recommended_tier_id: rec.tierId,
        recommendation_type: rec.type,
        recommendation_reason: rec.reasons?.join('; '),
        expected_benefits: { benefits: rec.expectedBenefits },
        price_impact: {
          currentPrice: rec.currentPrice,
          newPrice: rec.newPrice,
          priceDiff: rec.priceDiff || -rec.savings
        },
        display_count: 0,
        click_count: 0
      });
    }
  },

  async trackRecommendationDisplay(recommendationId) {
    const recommendation = await UpgradeRecommendation.findByPk(recommendationId);
    if (recommendation) {
      await recommendation.increment('display_count');
    }
  },

  async trackRecommendationClick(recommendationId) {
    const recommendation = await UpgradeRecommendation.findByPk(recommendationId);
    if (recommendation) {
      await recommendation.increment('click_count');
    }
  },

  async acceptRecommendation(recommendationId, userId) {
    const recommendation = await UpgradeRecommendation.findOne({
      where: { id: recommendationId, user_id: userId }
    });

    if (!recommendation) {
      throw new AppError('推荐不存在', 404, 'RECOMMENDATION_NOT_FOUND');
    }

    await recommendation.update({
      is_accepted: true,
      accepted_at: new Date()
    });

    return { success: true };
  },

  async getRecommendationStats(tierId) {
    const recommendations = await UpgradeRecommendation.findAll({
      where: { recommended_tier_id: tierId },
      attributes: [
        'recommendation_type',
        'is_accepted',
        'display_count',
        'click_count'
      ]
    });

    const total = recommendations.length;
    const accepted = recommendations.filter(r => r.is_accepted).length;
    const totalDisplays = recommendations.reduce((sum, r) => sum + (r.display_count || 0), 0);
    const totalClicks = recommendations.reduce((sum, r) => sum + (r.click_count || 0), 0);

    return {
      tierId,
      totalRecommendations: total,
      accepted: accepted,
      acceptanceRate: total > 0 ? (accepted / total * 100).toFixed(2) + '%' : '0%',
      totalDisplays,
      totalClicks,
      clickThroughRate: totalDisplays > 0 ? (totalClicks / totalDisplays * 100).toFixed(2) + '%' : '0%'
    };
  }
};

module.exports = upgradeRecommendationService;
