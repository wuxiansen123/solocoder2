const Joi = require('joi');
const invoiceService = require('../services/invoiceService');
const logger = require('../utils/logger');

const invoiceController = {
  async getInvoiceById(req, res, next) {
    try {
      const { invoiceId } = req.params;
      const userId = req.user.role === 'admin' ? null : req.user.id;
      
      const invoice = await invoiceService.getInvoiceById(invoiceId, userId);
      
      res.json({
        success: true,
        message: '获取发票成功',
        data: invoice
      });
    } catch (error) {
      logger.error('获取发票失败:', error);
      next(error);
    }
  },

  async getUserInvoices(req, res, next) {
    try {
      const userId = req.user.id;
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      const status = req.query.status;
      
      const result = await invoiceService.getUserInvoices(userId, { page, limit, status });
      
      res.json({
        success: true,
        message: '获取用户发票列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取用户发票列表失败:', error);
      next(error);
    }
  },

  async getAllInvoices(req, res, next) {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 20;
      const { status, user_id: userId, start_date: startDate, end_date: endDate } = req.query;
      
      const result = await invoiceService.getAllInvoices({
        page,
        limit,
        status,
        userId,
        startDate,
        endDate
      });
      
      res.json({
        success: true,
        message: '获取所有发票列表成功',
        data: result
      });
    } catch (error) {
      logger.error('获取所有发票列表失败:', error);
      next(error);
    }
  },

  async getRevenueStatistics(req, res, next) {
    try {
      const { start_date: startDate, end_date: endDate, group_by: groupBy = 'month' } = req.query;
      
      const stats = await invoiceService.getRevenueStatistics({
        startDate,
        endDate,
        groupBy
      });
      
      res.json({
        success: true,
        message: '获取收入统计成功',
        data: stats
      });
    } catch (error) {
      logger.error('获取收入统计失败:', error);
      next(error);
    }
  }
};

module.exports = invoiceController;
