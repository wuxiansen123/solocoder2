const Joi = require('joi');
const promotionService = require('../services/promotionService');
const logger = require('../utils/logger');

const promotionController = {
  async getAllPromotions(req, res, next) {
    try {
      const { page = 1, limit = 20, status, promotionType, isActive } = req.query;
      const result = await promotionService.getAllPromotions({
        page: parseInt(page),
        limit: parseInt(limit),
        status,
        promotionType,
        isActive: isActive !== undefined ? isActive === 'true' : undefined
      });
      
      res.json({
        success: true,
        message: '获取促销活动列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取促销活动列表失败:', error);
      next(error);
    }
  },

  async getActivePromotions(req, res, next) {
    try {
      const promotions = await promotionService.getActivePromotions(req.user?.id);
      
      res.json({
        success: true,
        message: '获取可用促销活动成功',
        data: promotions
      });
    } catch (error) {
      logger.error('获取可用促销活动失败:', error);
      next(error);
    }
  },

  async getPromotionById(req, res, next) {
    try {
      const { promotionId } = req.params;
      const promotion = await promotionService.getPromotionById(promotionId);
      
      res.json({
        success: true,
        message: '获取促销活动详情成功',
        data: promotion
      });
    } catch (error) {
      logger.error('获取促销活动详情失败:', error);
      next(error);
    }
  },

  async createPromotion(req, res, next) {
    try {
      const schema = Joi.object({
        code: Joi.string().required().max(50),
        name: Joi.string().required().max(100),
        description: Joi.string().allow('').optional(),
        promotion_type: Joi.string().valid(
          'time_limited_discount',
          'buy_one_get_one',
          'first_month_special',
          'bundle_deal',
          'flash_sale',
          'loyalty_reward',
          'referral_bonus'
        ).required(),
        start_time: Joi.date().required(),
        end_time: Joi.date().required(),
        timezone: Joi.string().default('Asia/Shanghai'),
        discount_type: Joi.string().valid('percentage', 'fixed', 'free').required(),
        discount_value: Joi.number().precision(2).optional(),
        discount_percentage: Joi.number().precision(2).optional(),
        maximum_discount: Joi.number().precision(2).optional(),
        minimum_order_value: Joi.number().precision(2).default(0),
        usage_limit: Joi.number().integer().default(0),
        per_user_limit: Joi.number().integer().default(1),
        target_audience: Joi.object().optional(),
        eligibility_rules: Joi.object().optional(),
        applicable_plans: Joi.array().items(Joi.string()).optional(),
        applicable_tiers: Joi.array().items(Joi.string()).optional(),
        auto_apply: Joi.boolean().default(false),
        stackable: Joi.boolean().default(false),
        display_settings: Joi.object().optional(),
        rules: Joi.array().items(
          Joi.object({
            ruleType: Joi.string().valid(
              'new_user_only',
              'tier_restricted',
              'plan_restricted',
              'subscription_count',
              'first_purchase',
              'date_range',
              'custom_condition'
            ).required(),
            ruleConfig: Joi.object().optional(),
            ruleOrder: Joi.number().integer().optional(),
            isNegative: Joi.boolean().optional()
          })
        ).optional()
      });

      const validated = await schema.validateAsync(req.body);
      const promotion = await promotionService.createPromotion(validated, req.user?.id);
      
      res.status(201).json({
        success: true,
        message: '创建促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('创建促销活动失败:', error);
      next(error);
    }
  },

  async updatePromotion(req, res, next) {
    try {
      const { promotionId } = req.params;
      
      const schema = Joi.object({
        name: Joi.string().max(100).optional(),
        description: Joi.string().allow('').optional(),
        start_time: Joi.date().optional(),
        end_time: Joi.date().optional(),
        discount_value: Joi.number().precision(2).optional(),
        discount_percentage: Joi.number().precision(2).optional(),
        maximum_discount: Joi.number().precision(2).optional(),
        minimum_order_value: Joi.number().precision(2).optional(),
        usage_limit: Joi.number().integer().optional(),
        per_user_limit: Joi.number().integer().optional(),
        target_audience: Joi.object().optional(),
        eligibility_rules: Joi.object().optional(),
        applicable_plans: Joi.array().items(Joi.string()).optional(),
        applicable_tiers: Joi.array().items(Joi.string()).optional(),
        auto_apply: Joi.boolean().optional(),
        stackable: Joi.boolean().optional(),
        display_settings: Joi.object().optional(),
        rules: Joi.array().items(
          Joi.object({
            ruleType: Joi.string().required(),
            ruleConfig: Joi.object().optional(),
            ruleOrder: Joi.number().integer().optional(),
            isNegative: Joi.boolean().optional()
          })
        ).optional()
      });

      const validated = await schema.validateAsync(req.body);
      const promotion = await promotionService.updatePromotion(promotionId, validated);
      
      res.json({
        success: true,
        message: '更新促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('更新促销活动失败:', error);
      next(error);
    }
  },

  async startPromotion(req, res, next) {
    try {
      const { promotionId } = req.params;
      const promotion = await promotionService.startPromotion(promotionId);
      
      res.json({
        success: true,
        message: '开始促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('开始促销活动失败:', error);
      next(error);
    }
  },

  async pausePromotion(req, res, next) {
    try {
      const { promotionId } = req.params;
      const promotion = await promotionService.pausePromotion(promotionId);
      
      res.json({
        success: true,
        message: '暂停促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('暂停促销活动失败:', error);
      next(error);
    }
  },

  async resumePromotion(req, res, next) {
    try {
      const { promotionId } = req.params;
      const promotion = await promotionService.resumePromotion(promotionId);
      
      res.json({
        success: true,
        message: '恢复促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('恢复促销活动失败:', error);
      next(error);
    }
  },

  async endPromotion(req, res, next) {
    try {
      const { promotionId } = req.params;
      const promotion = await promotionService.endPromotion(promotionId);
      
      res.json({
        success: true,
        message: '结束促销活动成功',
        data: promotion
      });
    } catch (error) {
      logger.error('结束促销活动失败:', error);
      next(error);
    }
  },

  async applyPromotion(req, res, next) {
    try {
      const schema = Joi.object({
        promotion_code: Joi.string().required(),
        order_amount: Joi.number().precision(2).positive().required(),
        subscription_id: Joi.string().uuid().optional(),
        order_id: Joi.string().uuid().optional()
      });

      const validated = await schema.validateAsync(req.body);
      
      let promotion;
      try {
        promotion = await promotionService.getPromotionByCode(validated.promotion_code);
      } catch (e) {
        promotion = await promotionService.getPromotionById(validated.promotion_code);
      }

      const result = await promotionService.applyPromotion(promotion.id, req.user.id, {
        orderAmount: validated.order_amount,
        subscriptionId: validated.subscription_id,
        orderId: validated.order_id
      });
      
      res.json({
        success: true,
        message: '应用促销活动成功',
        data: result
      });
    } catch (error) {
      logger.error('应用促销活动失败:', error);
      next(error);
    }
  },

  async getPromotionAnalytics(req, res, next) {
    try {
      const { promotionId } = req.params;
      const analytics = await promotionService.getPromotionAnalytics(promotionId);
      
      res.json({
        success: true,
        message: '获取促销活动分析成功',
        data: analytics
      });
    } catch (error) {
      logger.error('获取促销活动分析失败:', error);
      next(error);
    }
  }
};

module.exports = promotionController;
