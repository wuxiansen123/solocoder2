const Joi = require('joi');
const couponService = require('../services/couponService');
const logger = require('../utils/logger');

const couponController = {
  async getAllTemplates(req, res, next) {
    try {
      const { page = 1, limit = 20, status, couponType } = req.query;
      const result = await couponService.getAllTemplates({
        page: parseInt(page),
        limit: parseInt(limit),
        status: status !== undefined ? status === 'true' : undefined,
        couponType
      });
      
      res.json({
        success: true,
        message: '获取优惠券模板列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取优惠券模板列表失败:', error);
      next(error);
    }
  },

  async getTemplateById(req, res, next) {
    try {
      const { templateId } = req.params;
      const template = await couponService.getTemplateById(templateId);
      
      res.json({
        success: true,
        message: '获取优惠券模板成功',
        data: template
      });
    } catch (error) {
      logger.error('获取优惠券模板失败:', error);
      next(error);
    }
  },

  async createTemplate(req, res, next) {
    try {
      const schema = Joi.object({
        code: Joi.string().required().max(50),
        name: Joi.string().required().max(100),
        description: Joi.string().allow('').optional(),
        coupon_type: Joi.string().valid('fixed', 'percentage', 'free_trial').required(),
        discount_value: Joi.number().precision(2).required(),
        discount_percentage: Joi.number().precision(2).optional(),
        minimum_order_value: Joi.number().precision(2).default(0),
        maximum_discount: Joi.number().precision(2).optional(),
        total_quantity: Joi.number().integer().default(0),
        per_user_limit: Joi.number().integer().default(1),
        per_device_limit: Joi.number().integer().default(1),
        valid_from: Joi.date().optional(),
        valid_until: Joi.date().optional(),
        is_active: Joi.boolean().default(true),
        is_public: Joi.boolean().default(false),
        applies_to_plans: Joi.array().items(Joi.string()).optional(),
        applies_to_tiers: Joi.array().items(Joi.string()).optional(),
        eligibility_rules: Joi.object().optional(),
        redemption_rules: Joi.object().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const template = await couponService.createTemplate(validated, req.user?.id);
      
      res.status(201).json({
        success: true,
        message: '创建优惠券模板成功',
        data: template
      });
    } catch (error) {
      logger.error('创建优惠券模板失败:', error);
      next(error);
    }
  },

  async updateTemplate(req, res, next) {
    try {
      const { templateId } = req.params;
      
      const schema = Joi.object({
        name: Joi.string().max(100).optional(),
        description: Joi.string().allow('').optional(),
        discount_value: Joi.number().precision(2).optional(),
        discount_percentage: Joi.number().precision(2).optional(),
        minimum_order_value: Joi.number().precision(2).optional(),
        maximum_discount: Joi.number().precision(2).optional(),
        total_quantity: Joi.number().integer().optional(),
        per_user_limit: Joi.number().integer().optional(),
        per_device_limit: Joi.number().integer().optional(),
        valid_from: Joi.date().optional(),
        valid_until: Joi.date().optional(),
        is_active: Joi.boolean().optional(),
        is_public: Joi.boolean().optional(),
        applies_to_plans: Joi.array().items(Joi.string()).optional(),
        applies_to_tiers: Joi.array().items(Joi.string()).optional(),
        eligibility_rules: Joi.object().optional(),
        redemption_rules: Joi.object().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const template = await couponService.updateTemplate(templateId, validated);
      
      res.json({
        success: true,
        message: '更新优惠券模板成功',
        data: template
      });
    } catch (error) {
      logger.error('更新优惠券模板失败:', error);
      next(error);
    }
  },

  async deleteTemplate(req, res, next) {
    try {
      const { templateId } = req.params;
      await couponService.deleteTemplate(templateId);
      
      res.json({
        success: true,
        message: '删除优惠券模板成功'
      });
    } catch (error) {
      logger.error('删除优惠券模板失败:', error);
      next(error);
    }
  },

  async issueCoupon(req, res, next) {
    try {
      const schema = Joi.object({
        template_id: Joi.string().uuid().required(),
        source: Joi.string().valid('direct', 'promotion', 'referral').default('direct')
      });

      const validated = await schema.validateAsync(req.body);
      const deviceFingerprint = req.headers['x-device-fingerprint'] || req.ip;
      
      const coupon = await couponService.issueCoupon(validated.template_id, req.user.id, {
        deviceFingerprint,
        ipAddress: req.ip,
        source: validated.source
      });
      
      res.status(201).json({
        success: true,
        message: '领取优惠券成功',
        data: coupon
      });
    } catch (error) {
      logger.error('领取优惠券失败:', error);
      next(error);
    }
  },

  async bulkIssueCoupons(req, res, next) {
    try {
      const schema = Joi.object({
        template_id: Joi.string().uuid().required(),
        user_ids: Joi.array().items(Joi.string().uuid()).min(1).max(1000).required(),
        source: Joi.string().valid('bulk', 'promotion').default('bulk')
      });

      const validated = await schema.validateAsync(req.body);
      const deviceFingerprint = req.headers['x-device-fingerprint'];
      
      const result = await couponService.bulkIssueCoupons(validated.template_id, validated.user_ids, {
        deviceFingerprint,
        source: validated.source
      });
      
      res.json({
        success: true,
        message: '批量发放优惠券请求已提交',
        data: result
      });
    } catch (error) {
      logger.error('批量发放优惠券失败:', error);
      next(error);
    }
  },

  async redeemCoupon(req, res, next) {
    try {
      const schema = Joi.object({
        coupon_code: Joi.string().required(),
        order_amount: Joi.number().precision(2).positive().required(),
        subscription_id: Joi.string().uuid().optional(),
        invoice_id: Joi.string().uuid().optional(),
        order_id: Joi.string().uuid().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const deviceFingerprint = req.headers['x-device-fingerprint'] || req.ip;
      
      const result = await couponService.redeemCoupon(validated.coupon_code, req.user.id, {
        orderAmount: validated.order_amount,
        subscriptionId: validated.subscription_id,
        invoiceId: validated.invoice_id,
        orderId: validated.order_id,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        deviceFingerprint
      });
      
      res.json({
        success: true,
        message: '优惠券核销成功',
        data: result
      });
    } catch (error) {
      logger.error('核销优惠券失败:', error);
      next(error);
    }
  },

  async getUserCoupons(req, res, next) {
    try {
      const { page = 1, limit = 20, status } = req.query;
      const result = await couponService.getUserCoupons(req.user.id, {
        page: parseInt(page),
        limit: parseInt(limit),
        status
      });
      
      res.json({
        success: true,
        message: '获取用户优惠券列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取用户优惠券列表失败:', error);
      next(error);
    }
  },

  async getUserCouponById(req, res, next) {
    try {
      const { couponId } = req.params;
      const coupon = await couponService.getUserCouponById(couponId, req.user.id);
      
      res.json({
        success: true,
        message: '获取优惠券详情成功',
        data: coupon
      });
    } catch (error) {
      logger.error('获取优惠券详情失败:', error);
      next(error);
    }
  },

  async getCouponStats(req, res, next) {
    try {
      const { templateId } = req.params;
      const stats = await couponService.getCouponStats(templateId);
      
      res.json({
        success: true,
        message: '获取优惠券统计成功',
        data: stats
      });
    } catch (error) {
      logger.error('获取优惠券统计失败:', error);
      next(error);
    }
  },

  async revokeCoupon(req, res, next) {
    try {
      const { couponId } = req.params;
      await couponService.revokeCoupon(couponId, req.user?.id);
      
      res.json({
        success: true,
        message: '撤销优惠券成功'
      });
    } catch (error) {
      logger.error('撤销优惠券失败:', error);
      next(error);
    }
  }
};

module.exports = couponController;
