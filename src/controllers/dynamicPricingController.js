const Joi = require('joi');
const dynamicPricingService = require('../services/dynamicPricingService');
const logger = require('../utils/logger');

const dynamicPricingController = {
  async getAllRules(req, res, next) {
    try {
      const { page = 1, limit = 20, ruleType, isActive } = req.query;
      const result = await dynamicPricingService.getAllRules({
        page: parseInt(page),
        limit: parseInt(limit),
        ruleType,
        isActive: isActive !== undefined ? isActive === 'true' : undefined
      });
      
      res.json({
        success: true,
        message: '获取定价规则列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取定价规则列表失败:', error);
      next(error);
    }
  },

  async getRuleById(req, res, next) {
    try {
      const { ruleId } = req.params;
      const rule = await dynamicPricingService.getRuleById(ruleId);
      
      res.json({
        success: true,
        message: '获取定价规则成功',
        data: rule
      });
    } catch (error) {
      logger.error('获取定价规则失败:', error);
      next(error);
    }
  },

  async createRule(req, res, next) {
    try {
      const schema = Joi.object({
        name: Joi.string().required().max(100),
        description: Joi.string().allow('').optional(),
        rule_type: Joi.string().valid(
          'usage_based',
          'long_term_discount',
          'loyalty_discount',
          'ab_test_variant',
          'time_based',
          'segment_based'
        ).required(),
        is_active: Joi.boolean().default(true),
        priority: Joi.number().integer().default(0),
        conditions: Joi.object().optional(),
        adjustments: Joi.object().optional(),
        target_plans: Joi.array().items(Joi.string()).optional(),
        target_tiers: Joi.array().items(Joi.string()).optional(),
        effective_from: Joi.date().optional(),
        effective_until: Joi.date().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const rule = await dynamicPricingService.createRule(validated, req.user?.id);
      
      res.status(201).json({
        success: true,
        message: '创建定价规则成功',
        data: rule
      });
    } catch (error) {
      logger.error('创建定价规则失败:', error);
      next(error);
    }
  },

  async updateRule(req, res, next) {
    try {
      const { ruleId } = req.params;
      
      const schema = Joi.object({
        name: Joi.string().max(100).optional(),
        description: Joi.string().allow('').optional(),
        is_active: Joi.boolean().optional(),
        priority: Joi.number().integer().optional(),
        conditions: Joi.object().optional(),
        adjustments: Joi.object().optional(),
        target_plans: Joi.array().items(Joi.string()).optional(),
        target_tiers: Joi.array().items(Joi.string()).optional(),
        effective_from: Joi.date().optional(),
        effective_until: Joi.date().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const rule = await dynamicPricingService.updateRule(ruleId, validated);
      
      res.json({
        success: true,
        message: '更新定价规则成功',
        data: rule
      });
    } catch (error) {
      logger.error('更新定价规则失败:', error);
      next(error);
    }
  },

  async toggleRuleStatus(req, res, next) {
    try {
      const { ruleId } = req.params;
      const schema = Joi.object({
        is_active: Joi.boolean().required()
      });

      const validated = await schema.validateAsync(req.body);
      const result = await dynamicPricingService.toggleRuleStatus(ruleId, validated.is_active);
      
      res.json({
        success: true,
        message: validated.is_active ? '激活定价规则成功' : '停用定价规则成功',
        data: result
      });
    } catch (error) {
      logger.error('切换定价规则状态失败:', error);
      next(error);
    }
  },

  async deleteRule(req, res, next) {
    try {
      const { ruleId } = req.params;
      await dynamicPricingService.deleteRule(ruleId);
      
      res.json({
        success: true,
        message: '删除定价规则成功'
      });
    } catch (error) {
      logger.error('删除定价规则失败:', error);
      next(error);
    }
  },

  async calculatePrice(req, res, next) {
    try {
      const schema = Joi.object({
        plan_id: Joi.string().uuid().required(),
        billing_cycles: Joi.number().integer().min(1).default(1),
        is_renewal: Joi.boolean().default(false),
        usage_metrics: Joi.object().optional()
      });

      const validated = await schema.validateAsync(req.body);
      
      const result = await dynamicPricingService.calculatePrice(
        validated.plan_id,
        req.user.id,
        {
          billingCycles: validated.billing_cycles,
          isRenewal: validated.is_renewal,
          usageMetrics: validated.usage_metrics
        }
      );
      
      res.json({
        success: true,
        message: '计算价格成功',
        data: result
      });
    } catch (error) {
      logger.error('计算价格失败:', error);
      next(error);
    }
  },

  async calculateRenewalPrice(req, res, next) {
    try {
      const { subscriptionId } = req.params;
      const schema = Joi.object({
        billing_cycles: Joi.number().integer().min(1).default(1)
      });

      const validated = await schema.validateAsync(req.body);
      
      const result = await dynamicPricingService.calculateRenewalPrice(
        subscriptionId,
        { billingCycles: validated.billing_cycles }
      );
      
      res.json({
        success: true,
        message: '计算续费价格成功',
        data: result
      });
    } catch (error) {
      logger.error('计算续费价格失败:', error);
      next(error);
    }
  },

  async getLongTermDiscountTiers(req, res, next) {
    try {
      const { planId } = req.params;
      const tiers = await dynamicPricingService.getLongTermDiscountTiers(planId);
      
      res.json({
        success: true,
        message: '获取长期订阅折扣成功',
        data: tiers
      });
    } catch (error) {
      logger.error('获取长期订阅折扣失败:', error);
      next(error);
    }
  },

  async getLoyaltyDiscountInfo(req, res, next) {
    try {
      const info = await dynamicPricingService.getLoyaltyDiscountInfo(req.user.id);
      
      res.json({
        success: true,
        message: '获取忠诚度折扣信息成功',
        data: info
      });
    } catch (error) {
      logger.error('获取忠诚度折扣信息失败:', error);
      next(error);
    }
  },

  async getPricingPreview(req, res, next) {
    try {
      const schema = Joi.object({
        plan_id: Joi.string().uuid().required(),
        is_renewal: Joi.boolean().default(false),
        billing_cycles_options: Joi.array().items(Joi.number().integer().min(1)).optional()
      });

      const validated = await schema.validateAsync(req.body);
      
      const result = await dynamicPricingService.getPricingPreview(
        validated.plan_id,
        req.user.id,
        {
          isRenewal: validated.is_renewal,
          billingCyclesOptions: validated.billing_cycles_options
        }
      );
      
      res.json({
        success: true,
        message: '获取定价预览成功',
        data: result
      });
    } catch (error) {
      logger.error('获取定价预览失败:', error);
      next(error);
    }
  },

  async getPricingStats(req, res, next) {
    try {
      const stats = await dynamicPricingService.getPricingStats();
      
      res.json({
        success: true,
        message: '获取定价统计成功',
        data: stats
      });
    } catch (error) {
      logger.error('获取定价统计失败:', error);
      next(error);
    }
  }
};

module.exports = dynamicPricingController;
