const Joi = require('joi');
const paymentService = require('../services/paymentService');
const logger = require('../utils/logger');

const paymentController = {
  async createPaymentIntent(req, res, next) {
    try {
      const userId = req.user.id;
      
      const schema = Joi.object({
        amount: Joi.number().positive().required(),
        currency: Joi.string().default('CNY'),
        metadata: Joi.object().optional(),
        payment_method_type: Joi.string().default('card')
      });

      const validated = await schema.validateAsync(req.body);
      
      const result = await paymentService.createPaymentIntent(
        userId,
        validated.amount,
        {
          currency: validated.currency,
          metadata: validated.metadata,
          paymentMethodType: validated.payment_method_type
        }
      );
      
      res.json({
        success: true,
        message: '创建支付意向成功',
        data: result
      });
    } catch (error) {
      logger.error('创建支付意向失败:', error);
      next(error);
    }
  },

  async handleStripeWebhook(req, res, next) {
    try {
      const signature = req.headers['stripe-signature'];
      const body = req.rawBody || req.body;
      
      const result = await paymentService.processStripeWebhook(signature, body);
      
      res.json({
        success: true,
        message: 'Webhook 处理成功',
        data: result
      });
    } catch (error) {
      logger.error('处理 Stripe Webhook 失败:', error);
      next(error);
    }
  },

  async getPaymentById(req, res, next) {
    try {
      const { paymentId } = req.params;
      const userId = req.user.role === 'admin' ? null : req.user.id;
      
      const payment = await paymentService.getPaymentById(paymentId, userId);
      
      res.json({
        success: true,
        message: '获取支付记录成功',
        data: payment
      });
    } catch (error) {
      logger.error('获取支付记录失败:', error);
      next(error);
    }
  },

  async getUserPayments(req, res, next) {
    try {
      const userId = req.user.id;
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      const status = req.query.status;
      
      const result = await paymentService.getUserPayments(userId, { page, limit, status });
      
      res.json({
        success: true,
        message: '获取用户支付记录列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取用户支付记录列表失败:', error);
      next(error);
    }
  }
};

module.exports = paymentController;
