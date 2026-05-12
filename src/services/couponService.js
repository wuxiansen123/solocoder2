const { Op } = require('sequelize');
const { CouponTemplate, UserCoupon, CouponRedemption, User, UserSubscription } = require('../models');
const { cacheClient } = require('../config/redis');
const { publishToQueue } = require('../config/rabbitmq');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const COUPON_INVENTORY_PREFIX = 'coupon:inventory:';
const COUPON_USER_LIMIT_PREFIX = 'coupon:user_limit:';
const COUPON_DEVICE_LIMIT_PREFIX = 'coupon:device_limit:';
const COUPON_CACHE_TTL = 1800;
const BATCH_ISSUE_QUEUE = 'coupon_batch_issue';
const REDEMPTION_NOTIFY_QUEUE = 'coupon_redemption_notify';

const couponService = {
  async getAllTemplates(options = {}) {
    const { page = 1, limit = 20, status, couponType } = options;
    const offset = (page - 1) * limit;
    const where = {};
    
    if (status !== undefined) where.is_active = status;
    if (couponType) where.coupon_type = couponType;

    const { count, rows } = await CouponTemplate.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      templates: rows.map(this.formatTemplate),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getTemplateById(templateId) {
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }
    return this.formatTemplate(template);
  },

  async getTemplateByCode(code) {
    const template = await CouponTemplate.findOne({
      where: { code }
    });
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }
    return this.formatTemplate(template);
  },

  async createTemplate(templateData, createdBy) {
    const { code } = templateData;
    
    const existing = await CouponTemplate.findOne({ where: { code } });
    if (existing) {
      throw new AppError('优惠券码已存在', 409, 'COUPON_CODE_DUPLICATE');
    }

    if (templateData.coupon_type === 'percentage') {
      if (!templateData.discount_percentage || templateData.discount_percentage > 100 || templateData.discount_percentage <= 0) {
        throw new AppError('折扣券需要有效的折扣比例 (0-100)', 400, 'INVALID_DISCOUNT_PERCENTAGE');
      }
    }

    const template = await CouponTemplate.create({
      ...templateData,
      created_by: createdBy,
      used_quantity: 0
    });

    if (templateData.total_quantity > 0) {
      await this.setInventory(template.id, templateData.total_quantity);
    }

    logger.info(`创建优惠券模板: ${template.code}`);
    return this.formatTemplate(template);
  },

  async updateTemplate(templateId, templateData) {
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }

    if (template.used_quantity > 0 && templateData.coupon_type !== undefined) {
      throw new AppError('已有优惠券被使用，无法修改类型', 400, 'CANNOT_MODIFY_USED_TEMPLATE_TYPE');
    }

    await template.update(templateData);

    if (templateData.total_quantity !== undefined && templateData.total_quantity !== template.total_quantity) {
      await this.setInventory(template.id, templateData.total_quantity);
    }

    logger.info(`更新优惠券模板: ${template.code}`);
    return this.formatTemplate(template);
  },

  async deleteTemplate(templateId) {
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }

    const usedCount = await UserCoupon.count({
      where: {
        template_id: templateId,
        status: { [Op.in]: ['used', 'active'] }
      }
    });

    if (usedCount > 0) {
      throw new AppError('存在已发放的优惠券，无法删除', 400, 'TEMPLATE_HAS_ISSUED_COUPONS');
    }

    await this.deleteInventory(templateId);
    await template.destroy();
    
    logger.info(`删除优惠券模板: ${template.code}`);
    return { success: true };
  },

  async setInventory(templateId, quantity) {
    const key = `${COUPON_INVENTORY_PREFIX}${templateId}`;
    await cacheClient.set(key, quantity, 86400);
  },

  async getInventory(templateId) {
    const key = `${COUPON_INVENTORY_PREFIX}${templateId}`;
    const inventory = await cacheClient.get(key);
    return inventory ? parseInt(inventory, 10) : null;
  },

  async decrementInventory(templateId) {
    const key = `${COUPON_INVENTORY_PREFIX}${templateId}`;
    
    const current = await cacheClient.get(key);
    if (current === null) {
      const template = await CouponTemplate.findByPk(templateId);
      if (template) {
        await this.setInventory(templateId, template.total_quantity - template.used_quantity);
        return await this.decrementInventory(templateId);
      }
      return false;
    }
    
    const newVal = await cacheClient.decr(key);
    return newVal >= 0;
  },

  async deleteInventory(templateId) {
    const key = `${COUPON_INVENTORY_PREFIX}${templateId}`;
    await cacheClient.del(key);
  },

  async checkUserLimit(templateId, userId, perUserLimit) {
    if (!perUserLimit || perUserLimit <= 0) return true;
    
    const key = `${COUPON_USER_LIMIT_PREFIX}${templateId}:${userId}`;
    const count = await cacheClient.get(key);
    return count === null || parseInt(count, 10) < perUserLimit;
  },

  async incrementUserCount(templateId, userId) {
    const key = `${COUPON_USER_LIMIT_PREFIX}${templateId}:${userId}`;
    await cacheClient.incr(key);
    await cacheClient.expire(key, 86400);
  },

  async checkDeviceLimit(templateId, deviceFingerprint, perDeviceLimit) {
    if (!perDeviceLimit || perDeviceLimit <= 0 || !deviceFingerprint) return true;
    
    const key = `${COUPON_DEVICE_LIMIT_PREFIX}${templateId}:${deviceFingerprint}`;
    const count = await cacheClient.get(key);
    return count === null || parseInt(count, 10) < perDeviceLimit;
  },

  async incrementDeviceCount(templateId, deviceFingerprint) {
    if (!deviceFingerprint) return;
    
    const key = `${COUPON_DEVICE_LIMIT_PREFIX}${templateId}:${deviceFingerprint}`;
    await cacheClient.incr(key);
    await cacheClient.expire(key, 86400);
  },

  async validateCouponEligibility(template, userId, deviceFingerprint, options = {}) {
    const now = new Date();
    
    if (!template.is_active) {
      throw new AppError('优惠券已停用', 400, 'COUPON_INACTIVE');
    }

    if (template.valid_from && now < template.valid_from) {
      throw new AppError('优惠券尚未生效', 400, 'COUPON_NOT_VALID_YET');
    }

    if (template.valid_until && now > template.valid_until) {
      throw new AppError('优惠券已过期', 400, 'COUPON_EXPIRED');
    }

    const dbCount = await UserCoupon.count({
      where: { template_id: template.id, user_id: userId }
    });
    
    if (template.per_user_limit && dbCount >= template.per_user_limit) {
      throw new AppError('已达到领取上限', 400, 'USER_LIMIT_EXCEEDED');
    }

    const canGet = await this.checkUserLimit(template.id, userId, template.per_user_limit);
    if (!canGet) {
      throw new AppError('领取过于频繁，请稍后再试', 400, 'RATE_LIMITED');
    }

    if (template.per_device_limit > 0 && deviceFingerprint) {
      const canGetDevice = await this.checkDeviceLimit(template.id, deviceFingerprint, template.per_device_limit);
      if (!canGetDevice) {
        throw new AppError('设备领取过于频繁，请稍后再试', 400, 'DEVICE_LIMIT_EXCEEDED');
      }
    }

    if (template.total_quantity > 0) {
      const inventory = await this.getInventory(template.id);
      if (inventory !== null && inventory <= 0) {
        throw new AppError('优惠券已抢光', 400, 'COUPON_OUT_OF_STOCK');
      }
    }

    if (template.eligibility_rules) {
      const rules = template.eligibility_rules;
      
      if (rules.newUserOnly) {
        const hasSubscription = await UserSubscription.count({
          where: { user_id: userId }
        });
        if (hasSubscription > 0) {
          throw new AppError('仅限新用户领取', 400, 'NEW_USER_ONLY');
        }
      }

      if (rules.minSubscriptionMonths) {
        const oldestSub = await UserSubscription.findOne({
          where: { user_id: userId },
          order: [['created_at', 'ASC']]
        });
        
        if (!oldestSub) {
          throw new AppError('需要订阅满指定时长', 400, 'MIN_SUBSCRIPTION_MONTHS_REQUIRED');
        }
        
        const months = (now - oldestSub.created_at) / (1000 * 60 * 60 * 24 * 30);
        if (months < rules.minSubscriptionMonths) {
          throw new AppError(`需要订阅满${rules.minSubscriptionMonths}个月`, 400, 'MIN_SUBSCRIPTION_MONTHS_REQUIRED');
        }
      }

      if (rules.tierRestrictions && rules.tierRestrictions.length > 0) {
        const activeSub = await UserSubscription.findOne({
          where: { 
            user_id: userId,
            status: { [Op.in]: ['active', 'trialing'] }
          }
        });
        
        if (!activeSub || !rules.tierRestrictions.includes(activeSub.tier_id)) {
          throw new AppError('仅限指定会员等级领取', 400, 'TIER_RESTRICTION');
        }
      }
    }

    return true;
  },

  async issueCoupon(templateId, userId, options = {}) {
    const { deviceFingerprint, ipAddress, source = 'direct', sourceMetadata } = options;
    
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }

    await this.validateCouponEligibility(template, userId, deviceFingerprint);

    if (template.total_quantity > 0) {
      const success = await this.decrementInventory(templateId);
      if (!success) {
        throw new AppError('优惠券已抢光', 400, 'COUPON_OUT_OF_STOCK');
      }
    }

    const couponCode = this.generateCouponCode(template.code);
    
    const now = new Date();
    const validFrom = template.valid_from || now;
    let validUntil = template.valid_until;
    
    if (!validUntil && template.eligibility_rules?.validDays) {
      validUntil = new Date(now.getTime() + template.eligibility_rules.validDays * 24 * 60 * 60 * 1000);
    }

    const coupon = await UserCoupon.create({
      template_id: templateId,
      user_id: userId,
      coupon_code: couponCode,
      status: 'active',
      source,
      source_metadata: sourceMetadata,
      valid_from: validFrom,
      valid_until: validUntil,
      device_fingerprint: deviceFingerprint,
      ip_address: ipAddress
    });

    await this.incrementUserCount(templateId, userId);
    if (deviceFingerprint) {
      await this.incrementDeviceCount(templateId, deviceFingerprint);
    }

    await template.increment('used_quantity');

    logger.info(`发放优惠券: ${couponCode} 给用户: ${userId}`);
    return this.formatUserCoupon(coupon);
  },

  async bulkIssueCoupons(templateId, userIds, options = {}) {
    const { deviceFingerprint, source = 'bulk' } = options;
    
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }

    if (template.total_quantity > 0) {
      const inventory = await this.getInventory(templateId);
      if (inventory !== null && inventory < userIds.length) {
        throw new AppError(`库存不足，仅剩${inventory}张`, 400, 'INSUFFICIENT_INVENTORY');
      }
    }

    for (const userId of userIds) {
      await publishToQueue(BATCH_ISSUE_QUEUE, {
        templateId,
        userId,
        deviceFingerprint,
        source,
        timestamp: Date.now()
      });
    }

    logger.info(`批量发放优惠券: ${template.code}, 数量: ${userIds.length}`);
    return {
      success: true,
      queued: userIds.length,
      message: '已加入发放队列'
    };
  },

  async redeemCoupon(couponCode, userId, options = {}) {
    const { orderAmount, subscriptionId, invoiceId, ipAddress, userAgent, deviceFingerprint, orderId } = options;

    const coupon = await UserCoupon.findOne({
      where: { coupon_code: couponCode },
      include: [{ model: CouponTemplate, as: 'template' }]
    });

    if (!coupon) {
      throw new AppError('优惠券不存在', 404, 'COUPON_NOT_FOUND');
    }

    if (coupon.user_id !== userId) {
      throw new AppError('非本用户优惠券', 403, 'COUPON_NOT_OWNED');
    }

    if (coupon.status !== 'active') {
      throw new AppError('优惠券状态不可用', 400, 'COUPON_STATUS_INVALID');
    }

    const now = new Date();
    if (coupon.valid_until && now > coupon.valid_until) {
      throw new AppError('优惠券已过期', 400, 'COUPON_EXPIRED');
    }

    const template = coupon.template;
    
    if (orderAmount < template.minimum_order_value) {
      throw new AppError(`订单金额不满足最低${template.minimum_order_value}元要求`, 400, 'MIN_ORDER_AMOUNT_NOT_MET');
    }

    const discountAmount = this.calculateDiscount(template, orderAmount);

    await coupon.update({
      status: 'used',
      used_at: now,
      used_by_order_id: orderId
    });

    const redemption = await CouponRedemption.create({
      coupon_id: coupon.id,
      user_id: userId,
      template_id: template.id,
      order_id: orderId,
      subscription_id: subscriptionId,
      invoice_id: invoiceId,
      discount_applied: discountAmount,
      original_amount: orderAmount,
      final_amount: Math.max(0, orderAmount - discountAmount),
      redemption_metadata: { couponType: template.coupon_type },
      ip_address: ipAddress,
      user_agent: userAgent,
      device_fingerprint: deviceFingerprint
    });

    await publishToQueue(REDEMPTION_NOTIFY_QUEUE, {
      redemptionId: redemption.id,
      couponCode,
      userId,
      discountAmount,
      originalAmount: orderAmount,
      timestamp: Date.now()
    });

    logger.info(`核销优惠券: ${couponCode}, 用户: ${userId}, 优惠: ${discountAmount}`);

    return {
      success: true,
      discountAmount,
      finalAmount: Math.max(0, orderAmount - discountAmount),
      redemption: this.formatRedemption(redemption)
    };
  },

  calculateDiscount(template, orderAmount) {
    let discount = 0;
    
    switch (template.coupon_type) {
      case 'fixed':
        discount = parseFloat(template.discount_value);
        break;
      case 'percentage':
        discount = orderAmount * (parseFloat(template.discount_percentage) / 100);
        if (template.maximum_discount) {
          discount = Math.min(discount, parseFloat(template.maximum_discount));
        }
        break;
      case 'free_trial':
        discount = orderAmount;
        break;
      default:
        discount = 0;
    }
    
    return Math.min(discount, orderAmount);
  },

  async getUserCoupons(userId, options = {}) {
    const { status, page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;
    const where = { user_id: userId };
    
    if (status) where.status = status;

    const { count, rows } = await UserCoupon.findAndCountAll({
      where,
      include: [{ model: CouponTemplate, as: 'template' }],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      coupons: rows.map(c => this.formatUserCoupon(c)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getUserCouponById(couponId, userId) {
    const coupon = await UserCoupon.findOne({
      where: { id: couponId, user_id: userId },
      include: [{ model: CouponTemplate, as: 'template' }]
    });

    if (!coupon) {
      throw new AppError('优惠券不存在', 404, 'COUPON_NOT_FOUND');
    }

    return this.formatUserCoupon(coupon);
  },

  async revokeCoupon(couponId, adminUserId) {
    const coupon = await UserCoupon.findByPk(couponId);
    if (!coupon) {
      throw new AppError('优惠券不存在', 404, 'COUPON_NOT_FOUND');
    }

    if (coupon.status === 'used') {
      throw new AppError('已使用的优惠券无法撤销', 400, 'CANNOT_REVOKE_USED_COUPON');
    }

    await coupon.update({ status: 'revoked' });

    logger.info(`管理员撤销优惠券: ${coupon.coupon_code}, 操作者: ${adminUserId}`);
    return { success: true };
  },

  async processExpiredCoupons() {
    const now = new Date();
    
    const [updatedCount] = await UserCoupon.update(
      { status: 'expired' },
      {
        where: {
          status: 'active',
          valid_until: { [Op.lt]: now }
        }
      }
    );

    if (updatedCount > 0) {
      logger.info(`处理过期优惠券: ${updatedCount} 张已标记为过期`);
    }

    return { expiredCount: updatedCount };
  },

  async getCouponStats(templateId) {
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      throw new AppError('优惠券模板不存在', 404, 'COUPON_TEMPLATE_NOT_FOUND');
    }

    const [activeCount, usedCount, expiredCount] = await Promise.all([
      UserCoupon.count({ where: { template_id: templateId, status: 'active' } }),
      UserCoupon.count({ where: { template_id: templateId, status: 'used' } }),
      UserCoupon.count({ where: { template_id: templateId, status: 'expired' } })
    ]);

    const totalIssued = template.used_quantity;
    const usageRate = totalIssued > 0 ? (usedCount / totalIssued * 100).toFixed(2) : 0;

    const recentRedemptions = await CouponRedemption.findAndCountAll({
      where: { template_id: templateId },
      limit: 50,
      order: [['created_at', 'DESC']]
    });

    const totalDiscount = recentRedemptions.rows.reduce((sum, r) => sum + parseFloat(r.discount_applied), 0);
    const totalRevenue = recentRedemptions.rows.reduce((sum, r) => sum + parseFloat(r.final_amount), 0);

    return {
      templateId: template.id,
      templateCode: template.code,
      templateName: template.name,
      statistics: {
        totalIssued,
        totalAvailable: template.total_quantity > 0 ? template.total_quantity - totalIssued : null,
        active: activeCount,
        used: usedCount,
        expired: expiredCount,
        usageRate: `${usageRate}%`
      },
      financial: {
        totalDiscountApplied: totalDiscount,
        totalRevenueAfterDiscount: totalRevenue,
        redemptionsCount: recentRedemptions.count
      }
    };
  },

  generateCouponCode(prefix) {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `${prefix || 'CPN'}-${timestamp}-${random}`;
  },

  formatTemplate(template) {
    const json = template.toJSON ? template.toJSON() : template;
    return {
      id: json.id,
      code: json.code,
      name: json.name,
      description: json.description,
      couponType: json.coupon_type,
      discountValue: json.discount_value ? parseFloat(json.discount_value) : null,
      discountPercentage: json.discount_percentage ? parseFloat(json.discount_percentage) : null,
      minimumOrderValue: json.minimum_order_value ? parseFloat(json.minimum_order_value) : 0,
      maximumDiscount: json.maximum_discount ? parseFloat(json.maximum_discount) : null,
      totalQuantity: json.total_quantity,
      usedQuantity: json.used_quantity,
      perUserLimit: json.per_user_limit,
      perDeviceLimit: json.per_device_limit,
      validFrom: json.valid_from,
      validUntil: json.valid_until,
      isActive: json.is_active,
      isPublic: json.is_public,
      appliesToPlans: json.applies_to_plans,
      appliesToTiers: json.applies_to_tiers,
      eligibilityRules: json.eligibility_rules,
      redemptionRules: json.redemption_rules,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  },

  formatUserCoupon(coupon) {
    const json = coupon.toJSON ? coupon.toJSON() : coupon;
    return {
      id: json.id,
      templateId: json.template_id,
      userId: json.user_id,
      couponCode: json.coupon_code,
      status: json.status,
      source: json.source,
      sourceMetadata: json.source_metadata,
      issuedAt: json.issued_at,
      validFrom: json.valid_from,
      validUntil: json.valid_until,
      usedAt: json.used_at,
      usedByOrderId: json.used_by_order_id,
      template: json.template ? this.formatTemplate(json.template) : null,
      createdAt: json.created_at
    };
  },

  formatRedemption(redemption) {
    const json = redemption.toJSON ? redemption.toJSON() : redemption;
    return {
      id: json.id,
      couponId: json.coupon_id,
      userId: json.user_id,
      templateId: json.template_id,
      orderId: json.order_id,
      subscriptionId: json.subscription_id,
      invoiceId: json.invoice_id,
      discountApplied: parseFloat(json.discount_applied),
      originalAmount: parseFloat(json.original_amount),
      finalAmount: parseFloat(json.final_amount),
      createdAt: json.created_at
    };
  }
};

module.exports = couponService;
