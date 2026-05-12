const { Op } = require('sequelize');
const { MembershipTier, MembershipTierBenefit, UserSubscription, User } = require('../models');
const { cacheClient } = require('../config/redis');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const TIER_CACHE_KEY = 'tier:all';
const TIER_BENEFITS_CACHE_PREFIX = 'tier:benefits:';

const membershipTierService = {
  async getAllTiers(includeInactive = false) {
    const cacheKey = includeInactive ? `${TIER_CACHE_KEY}:all` : `${TIER_CACHE_KEY}:active`;
    const cached = await cacheClient.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    const where = includeInactive ? {} : { is_active: true };
    const tiers = await MembershipTier.findAll({
      where,
      include: [{
        model: MembershipTierBenefit,
        as: 'benefits'
      }],
      order: [['display_order', 'ASC']]
    });

    const result = tiers.map(tier => this.formatTierWithBenefits(tier));
    await cacheClient.set(cacheKey, result, 1800);
    
    return result;
  },

  async getTierById(tierId) {
    const cacheKey = `${TIER_CACHE_KEY}:${tierId}`;
    const cached = await cacheClient.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    const tier = await MembershipTier.findByPk(tierId, {
      include: [{
        model: MembershipTierBenefit,
        as: 'benefits'
      }]
    });

    if (!tier) {
      throw new AppError('会员等级不存在', 404, 'TIER_NOT_FOUND');
    }

    const result = this.formatTierWithBenefits(tier);
    await cacheClient.set(cacheKey, result, 1800);
    
    return result;
  },

  async createTier(tierData) {
    const { benefits, ...tierFields } = tierData;
    
    const existingTier = await MembershipTier.findOne({
      where: { code: tierFields.code }
    });
    
    if (existingTier) {
      throw new AppError('等级代码已存在', 409, 'TIER_CODE_DUPLICATE');
    }

    const tier = await MembershipTier.create(tierFields);

    if (benefits && benefits.length > 0) {
      await this.createBenefits(tier.id, benefits);
    }

    await this.invalidateTierCache();
    
    logger.info(`创建会员等级: ${tier.code}`);
    return this.getTierById(tier.id);
  },

  async updateTier(tierId, tierData) {
    const { benefits, ...tierFields } = tierData;
    
    const tier = await MembershipTier.findByPk(tierId);
    if (!tier) {
      throw new AppError('会员等级不存在', 404, 'TIER_NOT_FOUND');
    }

    await tier.update(tierFields);

    if (benefits !== undefined) {
      await MembershipTierBenefit.destroy({ where: { tier_id: tierId } });
      if (benefits.length > 0) {
        await this.createBenefits(tierId, benefits);
      }
    }

    await this.invalidateTierCache();
    
    logger.info(`更新会员等级: ${tier.code}`);
    return this.getTierById(tierId);
  },

  async createBenefits(tierId, benefits) {
    const benefitRecords = benefits.map(benefit => ({
      tier_id: tierId,
      ...benefit
    }));
    
    await MembershipTierBenefit.bulkCreate(benefitRecords);
  },

  async deleteTier(tierId) {
    const tier = await MembershipTier.findByPk(tierId);
    if (!tier) {
      throw new AppError('会员等级不存在', 404, 'TIER_NOT_FOUND');
    }

    const activeSubscriptions = await UserSubscription.count({
      where: {
        tier_id: tierId,
        status: { [Op.in]: ['active', 'trialing', 'past_due'] }
      }
    });

    if (activeSubscriptions > 0) {
      throw new AppError('该等级下存在活跃订阅，无法删除', 400, 'TIER_HAS_ACTIVE_SUBSCRIPTIONS');
    }

    await tier.destroy();
    await this.invalidateTierCache();
    
    logger.info(`删除会员等级: ${tier.code}`);
    return { success: true };
  },

  async getTierMembers(tierId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    const { count, rows } = await UserSubscription.findAndCountAll({
      where: {
        tier_id: tierId,
        status: { [Op.in]: ['active', 'trialing'] }
      },
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'email', 'name', 'phone']
      }],
      distinct: true,
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      members: rows.map(s => ({
        id: s.user.id,
        email: s.user.email,
        name: s.user.name,
        subscriptionId: s.id,
        subscribedAt: s.created_at,
        expiresAt: s.current_period_end
      })),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getTierStats() {
    const tiers = await this.getAllTiers(true);
    const stats = [];

    for (const tier of tiers) {
      const activeCount = await UserSubscription.count({
        where: {
          tier_id: tier.id,
          status: { [Op.in]: ['active', 'trialing'] }
        }
      });

      const totalCount = await UserSubscription.count({
        where: { tier_id: tier.id }
      });

      stats.push({
        tierId: tier.id,
        tierCode: tier.code,
        tierName: tier.name,
        activeMembers: activeCount,
        totalSubscriptions: totalCount,
        isActive: tier.is_active
      });
    }

    return stats;
  },

  async invalidateTierCache() {
    const keys = await cacheClient.keys(`${TIER_CACHE_KEY}*`);
    for (const key of keys) {
      await cacheClient.del(key.replace(cacheClient.prefix, ''));
    }
  },

  formatTierWithBenefits(tier) {
    const tierJson = tier.toJSON();
    const benefitsByType = {};

    if (tierJson.benefits) {
      for (const benefit of tierJson.benefits) {
        const type = benefit.benefit_type;
        if (!benefitsByType[type]) {
          benefitsByType[type] = [];
        }
        benefitsByType[type].push({
          key: benefit.benefit_key,
          value: benefit.benefit_value,
          description: benefit.description,
          metadata: benefit.benefit_metadata
        });
      }
    }

    return {
      id: tierJson.id,
      code: tierJson.code,
      name: tierJson.name,
      description: tierJson.description,
      displayOrder: tierJson.display_order,
      isActive: tierJson.is_active,
      minSubscriptionValue: tierJson.min_subscription_value,
      upgradeCriteria: tierJson.upgrade_criteria,
      downgradeCriteria: tierJson.downgrade_criteria,
      benefits: benefitsByType,
      createdAt: tierJson.created_at,
      updatedAt: tierJson.updated_at
    };
  }
};

module.exports = membershipTierService;
