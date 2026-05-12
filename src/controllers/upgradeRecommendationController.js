const Joi = require('joi');
const upgradeRecommendationService = require('../services/upgradeRecommendationService');
const logger = require('../utils/logger');

const upgradeRecommendationController = {
  async calculateTierChange(req, res, next) {
    try {
      const schema = Joi.object({
        new_plan_id: Joi.string().uuid().required(),
        effective_strategy: Joi.string().valid('immediate', 'next_cycle').default('immediate'),
        include_data_retention: Joi.boolean().default(true)
      });

      const validated = await schema.validateAsync(req.body);
      
      const result = await upgradeRecommendationService.calculateTierChange(
        req.user.id,
        validated.new_plan_id,
        {
          effectiveStrategy: validated.effective_strategy,
          includeDataRetention: validated.include_data_retention
        }
      );
      
      res.json({
        success: true,
        message: '升降级价格试算成功',
        data: result
      });
    } catch (error) {
      logger.error('升降级价格试算失败:', error);
      next(error);
    }
  },

  async getRecommendations(req, res, next) {
    try {
      const { limit = 3, include_downgrades = false } = req.query;
      
      const result = await upgradeRecommendationService.generateRecommendations(
        req.user.id,
        {
          limit: parseInt(limit),
          includeDowngrades: include_downgrades === 'true'
        }
      );
      
      res.json({
        success: true,
        message: '获取升级推荐成功',
        data: result
      });
    } catch (error) {
      logger.error('获取升级推荐失败:', error);
      next(error);
    }
  },

  async trackRecommendationDisplay(req, res, next) {
    try {
      const { recommendationId } = req.params;
      await upgradeRecommendationService.trackRecommendationDisplay(recommendationId);
      
      res.json({
        success: true,
        message: '记录展示成功'
      });
    } catch (error) {
      logger.error('记录展示失败:', error);
      next(error);
    }
  },

  async trackRecommendationClick(req, res, next) {
    try {
      const { recommendationId } = req.params;
      await upgradeRecommendationService.trackRecommendationClick(recommendationId);
      
      res.json({
        success: true,
        message: '记录点击成功'
      });
    } catch (error) {
      logger.error('记录点击失败:', error);
      next(error);
    }
  },

  async acceptRecommendation(req, res, next) {
    try {
      const { recommendationId } = req.params;
      const result = await upgradeRecommendationService.acceptRecommendation(
        recommendationId,
        req.user.id
      );
      
      res.json({
        success: true,
        message: '接受推荐成功',
        data: result
      });
    } catch (error) {
      logger.error('接受推荐失败:', error);
      next(error);
    }
  },

  async getRecommendationStats(req, res, next) {
    try {
      const { tierId } = req.params;
      const stats = await upgradeRecommendationService.getRecommendationStats(tierId);
      
      res.json({
        success: true,
        message: '获取推荐统计成功',
        data: stats
      });
    } catch (error) {
      logger.error('获取推荐统计失败:', error);
      next(error);
    }
  }
};

module.exports = upgradeRecommendationController;
