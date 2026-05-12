const { Op } = require('sequelize');
const { Promotion, PromotionRule, PromotionParticipation, User, UserSubscription, MembershipTier } = require('../models');
const { cacheClient } = require('../config/redis');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const ACTIVE_PROMOTIONS_CACHE = 'promotions:active';
const PROMOTION_CACHE_TTL = 600;

const promotionService = {
  async getAllPromotions(options = {}) {
    const { page = 1, limit = 20, status, promotionType, isActive } = options;
    const offset = (page - 1) * limit;
    const where = {};
    
    if (status) where.status = status;
    if (promotionType) where.promotion_type = promotionType;
    if (isActive !== undefined) where.is_active = isActive;

    const { count, rows } = await Promotion.findAndCountAll({
      where,
      include: [{ model: PromotionRule, as: 'rules', order: [['rule_order', 'ASC']] }],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      promotions: rows.map(this.formatPromotion),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getActivePromotions(userId) {
    const cacheKey = `${ACTIVE_PROMOTIONS_CACHE}:${userId || 'public'}`;
    const cached = await cacheClient.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    const now = new Date();
    const promotions = await Promotion.findAll({
      where: {
        status: 'active',
        start_time: { [Op.lte]: now },
        end_time: { [Op.gt]: now }
      },
      include: [{ model: PromotionRule, as: 'rules', order: [['rule_order', 'ASC']] }],
      order: [['start_time', 'ASC']]
    });

    const eligiblePromotions = [];
    for (const promotion of promotions) {
      if (promotion.auto_apply || promotion.is_public) {
        if (userId) {
          const isEligible = await this.checkEligibility(promotion, userId);
          if (isEligible) {
            eligiblePromotions.push(promotion);
          }
        } else if (promotion.is_public) {
          eligiblePromotions.push(promotion);
        }
      }
    }

    const result = eligiblePromotions.map(this.formatPromotion);
    await cacheClient.set(cacheKey, result, PROMOTION_CACHE_TTL);
    
    return result;
  },

  async getPromotionById(promotionId) {
    const promotion = await Promotion.findByPk(promotionId, {
      include: [{ model: PromotionRule, as: 'rules', order: [['rule_order', 'ASC']] }]
    });
    
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }
    
    return this.formatPromotion(promotion);
  },

  async getPromotionByCode(code) {
    const promotion = await Promotion.findOne({
      where: { code },
      include: [{ model: PromotionRule, as: 'rules', order: [['rule_order', 'ASC']] }]
    });
    
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }
    
    return this.formatPromotion(promotion);
  },

  async createPromotion(promotionData, createdBy) {
    const { code, rules, ...promotionFields } = promotionData;
    
    const existing = await Promotion.findOne({ where: { code } });
    if (existing) {
      throw new AppError('活动代码已存在', 409, 'PROMOTION_CODE_DUPLICATE');
    }

    const startDate = new Date(promotionFields.start_time);
    const endDate = new Date(promotionFields.end_time);
    const now = new Date();

    if (startDate >= endDate) {
      throw new AppError('结束时间必须晚于开始时间', 400, 'INVALID_TIME_RANGE');
    }

    let status = 'draft';
    if (promotionFields.status) {
      status = promotionFields.status;
    } else if (startDate <= now && endDate > now) {
      status = 'active';
    } else if (startDate > now) {
      status = 'scheduled';
    }

    const promotion = await Promotion.create({
      ...promotionFields,
      code,
      status,
      created_by: createdBy,
      usage_count: 0
    });

    if (rules && rules.length > 0) {
      await this.createPromotionRules(promotion.id, rules);
    }

    await this.invalidateActiveCache();
    
    logger.info(`创建促销活动: ${promotion.code}`);
    return this.getPromotionById(promotion.id);
  },

  async updatePromotion(promotionId, promotionData) {
    const { rules, ...promotionFields } = promotionData;
    
    const promotion = await Promotion.findByPk(promotionId);
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }

    if (promotion.status === 'active' && rules !== undefined) {
      throw new AppError('活动进行中，无法修改规则', 400, 'CANNOT_MODIFY_ACTIVE_PROMOTION');
    }

    if (promotionFields.start_time || promotionFields.end_time) {
      const startDate = new Date(promotionFields.start_time || promotion.start_time);
      const endDate = new Date(promotionFields.end_time || promotion.end_time);
      
      if (startDate >= endDate) {
        throw new AppError('结束时间必须晚于开始时间', 400, 'INVALID_TIME_RANGE');
      }

      const now = new Date();
      if (startDate <= now && endDate > now) {
        promotionFields.status = 'active';
      } else if (startDate > now) {
        promotionFields.status = 'scheduled';
      } else if (endDate <= now) {
        promotionFields.status = 'ended';
      }
    }

    await promotion.update(promotionFields);

    if (rules !== undefined) {
      await PromotionRule.destroy({ where: { promotion_id: promotionId } });
      if (rules.length > 0) {
        await this.createPromotionRules(promotionId, rules);
      }
    }

    await this.invalidateActiveCache();
    
    logger.info(`更新促销活动: ${promotion.code}`);
    return this.getPromotionById(promotionId);
  },

  async createPromotionRules(promotionId, rules) {
    const ruleRecords = rules.map((rule, index) => ({
      promotion_id: promotionId,
      rule_type: rule.ruleType,
      rule_config: rule.ruleConfig || {},
      rule_order: rule.ruleOrder !== undefined ? rule.ruleOrder : index,
      is_negative: rule.isNegative || false
    }));
    
    await PromotionRule.bulkCreate(ruleRecords);
  },

  async updatePromotionStatus(promotionId, status) {
    const promotion = await Promotion.findByPk(promotionId);
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }

    const validTransitions = {
      'draft': ['scheduled', 'cancelled'],
      'scheduled': ['active', 'cancelled'],
      'active': ['paused', 'ended'],
      'paused': ['active', 'ended'],
      'ended': [],
      'cancelled': []
    };

    const allowedTransitions = validTransitions[promotion.status] || [];
    if (!allowedTransitions.includes(status)) {
      throw new AppError(`无法从${promotion.status}切换到${status}`, 400, 'INVALID_STATUS_TRANSITION');
    }

    await promotion.update({ status });
    await this.invalidateActiveCache();
    
    logger.info(`更新促销活动状态: ${promotion.code} -> ${status}`);
    return this.getPromotionById(promotionId);
  },

  async startPromotion(promotionId) {
    return this.updatePromotionStatus(promotionId, 'active');
  },

  async pausePromotion(promotionId) {
    return this.updatePromotionStatus(promotionId, 'paused');
  },

  async resumePromotion(promotionId) {
    return this.updatePromotionStatus(promotionId, 'active');
  },

  async endPromotion(promotionId) {
    return this.updatePromotionStatus(promotionId, 'ended');
  },

  async checkEligibility(promotion, userId, options = {}) {
    if (promotion.status !== 'active') {
      return false;
    }

    const now = new Date();
    if (now < promotion.start_time || now >= promotion.end_time) {
      return false;
    }

    if (promotion.usage_limit > 0 && promotion.usage_count >= promotion.usage_limit) {
      return false;
    }

    const rules = promotion.rules || await PromotionRule.findAll({
      where: { promotion_id: promotion.id },
      order: [['rule_order', 'ASC']]
    });

    for (const rule of rules) {
      const result = await this.evaluateRule(rule, userId, options);
      if (rule.is_negative && result) {
        return false;
      }
      if (!rule.is_negative && !result) {
        return false;
      }
    }

    if (promotion.per_user_limit > 0) {
      const userParticipations = await PromotionParticipation.count({
        where: {
          promotion_id: promotion.id,
          user_id: userId
        }
      });
      if (userParticipations >= promotion.per_user_limit) {
        return false;
      }
    }

    return true;
  },

  async evaluateRule(rule, userId, options = {}) {
    const config = rule.rule_config || {};
    
    switch (rule.rule_type) {
      case 'new_user_only':
        return await this.evaluateNewUserRule(userId, config);
      
      case 'tier_restricted':
        return await this.evaluateTierRestrictionRule(userId, config);
      
      case 'plan_restricted':
        return await this.evaluatePlanRestrictionRule(userId, config);
      
      case 'subscription_count':
        return await this.evaluateSubscriptionCountRule(userId, config);
      
      case 'first_purchase':
        return await this.evaluateFirstPurchaseRule(userId, config);
      
      case 'date_range':
        return this.evaluateDateRangeRule(config);
      
      case 'custom_condition':
        return this.evaluateCustomRule(userId, config, options);
      
      default:
        return true;
    }
  },

  async evaluateNewUserRule(userId, config) {
    const subscriptions = await UserSubscription.count({ where: { user_id: userId } });
    const daysSinceCreation = config.maxDaysSinceCreation || 7;
    
    const user = await User.findByPk(userId);
    if (!user) return false;
    
    const daysOld = (Date.now() - new Date(user.created_at).getTime()) / (1000 * 60 * 60 * 24);
    
    return subscriptions === 0 && daysOld <= daysSinceCreation;
  },

  async evaluateTierRestrictionRule(userId, config) {
    const allowedTiers = config.tierIds || [];
    
    const activeSubscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing'] }
      },
      include: [{ model: MembershipTier, as: 'tier' }]
    });
    
    if (!activeSubscription) return config.allowNewUsers || false;
    
    return allowedTiers.includes(activeSubscription.tier_id) || 
           (activeSubscription.tier && allowedTiers.includes(activeSubscription.tier.code));
  },

  async evaluatePlanRestrictionRule(userId, config) {
    const allowedPlans = config.planIds || [];
    
    const activeSubscription = await UserSubscription.findOne({
      where: {
        user_id: userId,
        status: { [Op.in]: ['active', 'trialing'] }
      }
    });
    
    if (!activeSubscription) return config.allowNewUsers || false;
    
    return allowedPlans.includes(activeSubscription.plan_id);
  },

  async evaluateSubscriptionCountRule(userId, config) {
    const minCount = config.min || 0;
    const maxCount = config.max || Infinity;
    
    const count = await UserSubscription.count({
      where: { user_id: userId }
    });
    
    return count >= minCount && count <= maxCount;
  },

  async evaluateFirstPurchaseRule(userId, config) {
    const participations = await PromotionParticipation.count({
      where: { user_id: userId }
    });
    return participations === 0;
  },

  evaluateDateRangeRule(config) {
    const now = new Date();
    const startDate = config.startDate ? new Date(config.startDate) : null;
    const endDate = config.endDate ? new Date(config.endDate) : null;
    
    if (startDate && now < startDate) return false;
    if (endDate && now >= endDate) return false;
    
    return true;
  },

  evaluateCustomRule(userId, config, options = {}) {
    return true;
  },

  async calculateDiscount(promotion, orderAmount) {
    let discount = 0;
    
    switch (promotion.discount_type) {
      case 'fixed':
        discount = parseFloat(promotion.discount_value || 0);
        break;
      case 'percentage':
        discount = orderAmount * (parseFloat(promotion.discount_percentage || 0) / 100);
        if (promotion.maximum_discount) {
          discount = Math.min(discount, parseFloat(promotion.maximum_discount));
        }
        break;
      case 'free':
        discount = orderAmount;
        break;
      default:
        discount = 0;
    }
    
    if (promotion.minimum_order_value && orderAmount < promotion.minimum_order_value) {
      discount = 0;
    }
    
    return Math.min(discount, orderAmount);
  },

  async applyPromotion(promotionId, userId, options = {}) {
    const { orderAmount, subscriptionId, orderId } = options;
    
    const promotion = await Promotion.findByPk(promotionId, {
      include: [{ model: PromotionRule, as: 'rules', order: [['rule_order', 'ASC']] }]
    });
    
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }

    const isEligible = await this.checkEligibility(promotion, userId, options);
    if (!isEligible) {
      throw new AppError('不符合活动参与条件', 400, 'NOT_ELIGIBLE');
    }

    const discountAmount = this.calculateDiscount(promotion, orderAmount);

    const participation = await PromotionParticipation.create({
      promotion_id: promotion.id,
      user_id: userId,
      subscription_id: subscriptionId,
      order_id: orderId,
      discount_applied: discountAmount,
      original_amount: orderAmount,
      final_amount: Math.max(0, orderAmount - discountAmount),
      participation_metadata: {
        promotionType: promotion.promotion_type,
        orderAmount
      }
    });

    await promotion.increment('usage_count');

    logger.info(`参与促销活动: ${promotion.code}, 用户: ${userId}, 优惠: ${discountAmount}`);

    return {
      success: true,
      promotionId: promotion.id,
      promotionCode: promotion.code,
      discountAmount,
      finalAmount: Math.max(0, orderAmount - discountAmount),
      participationId: participation.id
    };
  },

  async getPromotionAnalytics(promotionId) {
    const promotion = await Promotion.findByPk(promotionId);
    if (!promotion) {
      throw new AppError('促销活动不存在', 404, 'PROMOTION_NOT_FOUND');
    }

    const participations = await PromotionParticipation.findAll({
      where: { promotion_id: promotionId },
      order: [['created_at', 'ASC']]
    });

    const totalParticipants = participations.length;
    const uniqueUsers = new Set(participations.map(p => p.user_id)).size;
    
    const totalDiscount = participations.reduce((sum, p) => sum + parseFloat(p.discount_applied), 0);
    const totalRevenue = participations.reduce((sum, p) => sum + parseFloat(p.final_amount), 0);
    const originalTotal = participations.reduce((sum, p) => sum + parseFloat(p.original_amount), 0);

    const avgOrderValue = totalParticipants > 0 ? (originalTotal / totalParticipants) : 0;
    const conversionRate = promotion.usage_limit > 0 
      ? ((promotion.usage_count / promotion.usage_limit) * 100).toFixed(2)
      : null;

    const dailyStats = this.aggregateDailyStats(participations);
    const topUsers = this.getTopParticipatingUsers(participations, 10);

    return {
      promotion: this.formatPromotion(promotion),
      overview: {
        totalParticipants,
        uniqueUsers,
        totalDiscount,
        totalRevenue,
        originalTotal,
        avgOrderValue,
        roi: originalTotal > 0 
          ? ((originalTotal - totalDiscount) / totalDiscount * 100).toFixed(2) + '%'
          : null,
        conversionRate: conversionRate ? conversionRate + '%' : null
      },
      dailyStats,
      topUsers
    };
  },

  aggregateDailyStats(participations) {
    const stats = {};
    
    for (const participation of participations) {
      const date = participation.created_at.toISOString().split('T')[0];
      if (!stats[date]) {
        stats[date] = {
          date,
          participants: 0,
          discount: 0,
          revenue: 0
        };
      }
      stats[date].participants++;
      stats[date].discount += parseFloat(participation.discount_applied);
      stats[date].revenue += parseFloat(participation.final_amount);
    }
    
    return Object.values(stats);
  },

  getTopParticipatingUsers(participations, limit = 10) {
    const userStats = {};
    
    for (const participation of participations) {
      const userId = participation.user_id;
      if (!userStats[userId]) {
        userStats[userId] = {
          userId,
          participationCount: 0,
          totalDiscount: 0,
          totalSpent: 0
        };
      }
      userStats[userId].participationCount++;
      userStats[userId].totalDiscount += parseFloat(participation.discount_applied);
      userStats[userId].totalSpent += parseFloat(participation.final_amount);
    }
    
    return Object.values(userStats)
      .sort((a, b) => b.participationCount - a.participationCount)
      .slice(0, limit);
  },

  async processScheduledPromotions() {
    const now = new Date();
    
    const [toActivate] = await Promotion.update(
      { status: 'active' },
      {
        where: {
          status: 'scheduled',
          start_time: { [Op.lte]: now },
          end_time: { [Op.gt]: now }
        }
      }
    );

    const [toEnd] = await Promotion.update(
      { status: 'ended' },
      {
        where: {
          status: { [Op.in]: ['active', 'scheduled'] },
          end_time: { [Op.lte]: now }
        }
      }
    );

    if (toActivate > 0 || toEnd > 0) {
      await this.invalidateActiveCache();
      logger.info(`促销活动调度: 激活${toActivate}个, 结束${toEnd}个`);
    }

    return { activated: toActivate, ended: toEnd };
  },

  async invalidateActiveCache() {
    const keys = await cacheClient.keys(`${ACTIVE_PROMOTIONS_CACHE}*`);
    for (const key of keys) {
      await cacheClient.del(key.replace(cacheClient.prefix, ''));
    }
  },

  formatPromotion(promotion) {
    const json = promotion.toJSON ? promotion.toJSON() : promotion;
    return {
      id: json.id,
      code: json.code,
      name: json.name,
      description: json.description,
      promotionType: json.promotion_type,
      status: json.status,
      startTime: json.start_time,
      endTime: json.end_time,
      timezone: json.timezone,
      discountType: json.discount_type,
      discountValue: json.discount_value ? parseFloat(json.discount_value) : null,
      discountPercentage: json.discount_percentage ? parseFloat(json.discount_percentage) : null,
      maximumDiscount: json.maximum_discount ? parseFloat(json.maximum_discount) : null,
      minimumOrderValue: json.minimum_order_value ? parseFloat(json.minimum_order_value) : 0,
      usageLimit: json.usage_limit,
      usageCount: json.usage_count,
      perUserLimit: json.per_user_limit,
      targetAudience: json.target_audience,
      eligibilityRules: json.eligibility_rules,
      applicablePlans: json.applicable_plans,
      applicableTiers: json.applicable_tiers,
      autoApply: json.auto_apply,
      stackable: json.stackable,
      displaySettings: json.display_settings,
      rules: json.rules ? json.rules.map(r => ({
        id: r.id,
        ruleType: r.rule_type,
        ruleConfig: r.rule_config,
        ruleOrder: r.rule_order,
        isNegative: r.is_negative
      })) : [],
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  }
};

module.exports = promotionService;
