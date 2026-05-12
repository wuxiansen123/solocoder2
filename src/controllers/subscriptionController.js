const Joi = require('joi');
const subscriptionService = require('../services/subscriptionService');
const invoiceService = require('../services/invoiceService');
const logger = require('../utils/logger');

const subscriptionController = {
  async getAllPlans(req, res, next) {
    try {
      const includeInactive = req.query.include_inactive === 'true' && req.user?.role === 'admin';
      const tierId = req.query.tier_id;
      
      const plans = await subscriptionService.getAllPlans({ includeInactive, tierId });
      
      res.json({
        success: true,
        message: '获取订阅计划列表成功',
        data: plans
      });
    } catch (error) {
      logger.error('获取订阅计划列表失败:', error);
      next(error);
    }
  },

  async getPlanById(req, res, next) {
    try {
      const { planId } = req.params;
      const plan = await subscriptionService.getPlanById(planId);
      
      res.json({
        success: true,
        message: '获取订阅计划成功',
        data: plan
      });
    } catch (error) {
      logger.error('获取订阅计划失败:', error);
      next(error);
    }
  },

  async createPlan(req, res, next) {
    try {
      const schema = Joi.object({
        tier_id: Joi.string().uuid().required(),
        code: Joi.string().required().max(50),
        name: Joi.string().required().max(100),
        description: Joi.string().allow('').optional(),
        billing_cycle: Joi.string().valid('monthly', 'quarterly', 'yearly', 'custom').required(),
        billing_interval: Joi.number().integer().default(1),
        base_price: Joi.number().positive().required(),
        currency: Joi.string().default('CNY'),
        pricing_strategy: Joi.string().valid('standard', 'tiered', 'volume', 'package').default('standard'),
        is_active: Joi.boolean().default(true),
        has_trial: Joi.boolean().default(false),
        trial_days: Joi.number().integer().min(0).default(0),
        is_visible: Joi.boolean().default(true),
        sort_order: Joi.number().integer().default(0)
      });

      const validated = await schema.validateAsync(req.body);
      const plan = await subscriptionService.createPlan(validated);
      
      res.status(201).json({
        success: true,
        message: '创建订阅计划成功',
        data: plan
      });
    } catch (error) {
      logger.error('创建订阅计划失败:', error);
      next(error);
    }
  },

  async updatePlan(req, res, next) {
    try {
      const { planId } = req.params;
      
      const schema = Joi.object({
        name: Joi.string().max(100).optional(),
        description: Joi.string().allow('').optional(),
        base_price: Joi.number().positive().optional(),
        is_active: Joi.boolean().optional(),
        has_trial: Joi.boolean().optional(),
        trial_days: Joi.number().integer().min(0).optional(),
        is_visible: Joi.boolean().optional(),
        sort_order: Joi.number().integer().optional()
      });

      const validated = await schema.validateAsync(req.body);
      const plan = await subscriptionService.updatePlan(planId, validated);
      
      res.json({
        success: true,
        message: '更新订阅计划成功',
        data: plan
      });
    } catch (error) {
      logger.error('更新订阅计划失败:', error);
      next(error);
    }
  },

  async deletePlan(req, res, next) {
    try {
      const { planId } = req.params;
      await subscriptionService.deletePlan(planId);
      
      res.json({
        success: true,
        message: '删除订阅计划成功',
        data: null
      });
    } catch (error) {
      logger.error('删除订阅计划失败:', error);
      next(error);
    }
  },

  async createSubscription(req, res, next) {
    try {
      const userId = req.user.id;
      
      const schema = Joi.object({
        plan_id: Joi.string().uuid().required(),
        quantity: Joi.number().integer().min(1).default(1),
        use_trial: Joi.boolean().default(true),
        metadata: Joi.object().optional()
      });

      const validated = await schema.validateAsync(req.body);
      
      const subscription = await subscriptionService.createSubscription(
        userId,
        validated.plan_id,
        {
          quantity: validated.quantity,
          useTrial: validated.use_trial,
          metadata: validated.metadata
        }
      );
      
      res.status(201).json({
        success: true,
        message: '创建订阅成功',
        data: subscription
      });
    } catch (error) {
      logger.error('创建订阅失败:', error);
      next(error);
    }
  },

  async getActiveSubscription(req, res, next) {
    try {
      const userId = req.user.id;
      const subscription = await subscriptionService.getActiveSubscription(userId);
      
      res.json({
        success: true,
        message: '获取活跃订阅成功',
        data: subscription
      });
    } catch (error) {
      logger.error('获取活跃订阅失败:', error);
      next(error);
    }
  },

  async getUserSubscriptions(req, res, next) {
    try {
      const userId = req.user.id;
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      const status = req.query.status;
      
      const result = await subscriptionService.getUserSubscriptions(userId, { page, limit, status });
      
      res.json({
        success: true,
        message: '获取用户订阅列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取用户订阅列表失败:', error);
      next(error);
    }
  },

  async getSubscriptionById(req, res, next) {
    try {
      const { subscriptionId } = req.params;
      const userId = req.user.role === 'admin' ? null : req.user.id;
      
      const subscription = await subscriptionService.getSubscriptionById(subscriptionId, userId);
      
      res.json({
        success: true,
        message: '获取订阅成功',
        data: subscription
      });
    } catch (error) {
      logger.error('获取订阅失败:', error);
      next(error);
    }
  },

  async cancelSubscription(req, res, next) {
    try {
      const { subscriptionId } = req.params;
      const userId = req.user.id;
      
      const schema = Joi.object({
        reason: Joi.string().allow('').optional(),
        cancel_at_period_end: Joi.boolean().default(true)
      });

      const validated = await schema.validateAsync(req.body);
      
      const subscription = await subscriptionService.cancelSubscription(
        subscriptionId,
        userId,
        {
          reason: validated.reason,
          cancelAtPeriodEnd: validated.cancel_at_period_end
        }
      );
      
      res.json({
        success: true,
        message: '取消订阅成功',
        data: subscription
      });
    } catch (error) {
      logger.error('取消订阅失败:', error);
      next(error);
    }
  },

  async changeSubscriptionPlan(req, res, next) {
    try {
      const { subscriptionId } = req.params;
      const userId = req.user.id;
      
      const schema = Joi.object({
        new_plan_id: Joi.string().uuid().required()
      });

      const validated = await schema.validateAsync(req.body);
      
      const subscription = await subscriptionService.changeSubscriptionPlan(
        subscriptionId,
        userId,
        validated.new_plan_id
      );
      
      res.json({
        success: true,
        message: '订阅计划变更成功',
        data: subscription
      });
    } catch (error) {
      logger.error('变更订阅计划失败:', error);
      next(error);
    }
  },

  async getSubscriptionChanges(req, res, next) {
    try {
      const { subscriptionId } = req.params;
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      
      const result = await subscriptionService.getSubscriptionChanges(subscriptionId, { page, limit });
      
      res.json({
        success: true,
        message: '获取订阅变更历史成功',
        data: result
      });
    } catch (error) {
      logger.error('获取订阅变更历史失败:', error);
      next(error);
    }
  }
};

module.exports = subscriptionController;
