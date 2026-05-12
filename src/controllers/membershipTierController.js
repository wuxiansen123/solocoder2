const Joi = require('joi');
const membershipTierService = require('../services/membershipTierService');
const logger = require('../utils/logger');

const membershipTierController = {
  async getAllTiers(req, res, next) {
    try {
      const includeInactive = req.query.include_inactive === 'true' && req.user?.role === 'admin';
      const tiers = await membershipTierService.getAllTiers(includeInactive);
      
      res.json({
        success: true,
        message: '获取会员等级列表成功',
        data: tiers
      });
    } catch (error) {
      logger.error('获取会员等级列表失败:', error);
      next(error);
    }
  },

  async getTierById(req, res, next) {
    try {
      const { tierId } = req.params;
      const tier = await membershipTierService.getTierById(tierId);
      
      res.json({
        success: true,
        message: '获取会员等级成功',
        data: tier
      });
    } catch (error) {
      logger.error('获取会员等级失败:', error);
      next(error);
    }
  },

  async createTier(req, res, next) {
    try {
      const schema = Joi.object({
        code: Joi.string().required().max(50),
        name: Joi.string().required().max(100),
        description: Joi.string().allow('').optional(),
        display_order: Joi.number().integer().default(0),
        is_active: Joi.boolean().default(true),
        min_subscription_value: Joi.number().default(0),
        upgrade_criteria: Joi.object().optional(),
        downgrade_criteria: Joi.object().optional(),
        benefits: Joi.array().items(
          Joi.object({
            benefit_type: Joi.string().required(),
            benefit_key: Joi.string().required(),
            benefit_value: Joi.string().allow('').optional(),
            benefit_metadata: Joi.object().optional(),
            description: Joi.string().allow('').optional()
          })
        ).optional()
      });

      const validated = await schema.validateAsync(req.body);
      const tier = await membershipTierService.createTier(validated);
      
      res.status(201).json({
        success: true,
        message: '创建会员等级成功',
        data: tier
      });
    } catch (error) {
      logger.error('创建会员等级失败:', error);
      next(error);
    }
  },

  async updateTier(req, res, next) {
    try {
      const { tierId } = req.params;
      
      const schema = Joi.object({
        name: Joi.string().max(100).optional(),
        description: Joi.string().allow('').optional(),
        display_order: Joi.number().integer().optional(),
        is_active: Joi.boolean().optional(),
        min_subscription_value: Joi.number().optional(),
        upgrade_criteria: Joi.object().optional(),
        downgrade_criteria: Joi.object().optional(),
        benefits: Joi.array().items(
          Joi.object({
            benefit_type: Joi.string().required(),
            benefit_key: Joi.string().required(),
            benefit_value: Joi.string().allow('').optional(),
            benefit_metadata: Joi.object().optional(),
            description: Joi.string().allow('').optional()
          })
        ).optional()
      });

      const validated = await schema.validateAsync(req.body);
      const tier = await membershipTierService.updateTier(tierId, validated);
      
      res.json({
        success: true,
        message: '更新会员等级成功',
        data: tier
      });
    } catch (error) {
      logger.error('更新会员等级失败:', error);
      next(error);
    }
  },

  async deleteTier(req, res, next) {
    try {
      const { tierId } = req.params;
      await membershipTierService.deleteTier(tierId);
      
      res.json({
        success: true,
        message: '删除会员等级成功',
        data: null
      });
    } catch (error) {
      logger.error('删除会员等级失败:', error);
      next(error);
    }
  },

  async getTierMembers(req, res, next) {
    try {
      const { tierId } = req.params;
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      
      const result = await membershipTierService.getTierMembers(tierId, { page, limit });
      
      res.json({
        success: true,
        message: '获取等级会员列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取等级会员列表失败:', error);
      next(error);
    }
  },

  async getTierStats(req, res, next) {
    try {
      const stats = await membershipTierService.getTierStats();
      
      res.json({
        success: true,
        message: '获取等级统计成功',
        data: stats
      });
    } catch (error) {
      logger.error('获取等级统计失败:', error);
      next(error);
    }
  }
};

module.exports = membershipTierController;
