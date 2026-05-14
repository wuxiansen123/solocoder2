const Joi = require('joi');
const { Op } = require('sequelize');
const {
  ReportSubscription,
  ReportHistory,
  Dashboard,
} = require('../models');
const reportGenerator = require('../services/reportGenerator');
const scheduler = require('../services/scheduler');
const logger = require('../utils/logger');
const path = require('path');
const fs = require('fs');
const config = require('../config');

const subscriptionSchema = Joi.object({
  name: Joi.string().max(200).required(),
  dashboardId: Joi.string().uuid().required(),
  chartIds: Joi.array().items(Joi.string().uuid()).default([]),
  cronExpression: Joi.string().required(),
  timezone: Joi.string().default('Asia/Shanghai'),
  recipients: Joi.array().items(Joi.string().email()).default([]),
  reportType: Joi.string().valid('pdf', 'png', 'html').default('pdf'),
  templateConfig: Joi.object().default({}),
  coverTitle: Joi.string().max(200).allow('', null),
  watermarkText: Joi.string().max(100).allow('', null),
  includeChartTitles: Joi.boolean().default(true),
  isEnabled: Joi.boolean().default(true),
});

async function listSubscriptions(req, res) {
  try {
    const { page = 1, pageSize = 20, dashboardId, isEnabled } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { createdBy: req.user.id };
    if (dashboardId) where.dashboardId = dashboardId;
    if (isEnabled !== undefined) where.isEnabled = isEnabled === 'true';

    const { count, rows } = await ReportSubscription.findAndCountAll({
      where,
      include: [{ model: Dashboard, as: 'dashboard', attributes: ['id', 'name'] }],
      offset,
      limit: parseInt(pageSize),
      order: [['createdAt', 'DESC']],
    });

    res.json({
      success: true,
      data: {
        items: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    });
  } catch (error) {
    logger.error(`List subscriptions error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list subscriptions' });
  }
}

async function getSubscription(req, res) {
  try {
    const { id } = req.params;
    const subscription = await ReportSubscription.findOne({
      where: { id, createdBy: req.user.id },
      include: [{ model: Dashboard, as: 'dashboard' }],
    });

    if (!subscription) {
      return res.status(404).json({ success: false, error: 'Subscription not found' });
    }

    res.json({ success: true, data: subscription });
  } catch (error) {
    logger.error(`Get subscription error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get subscription' });
  }
}

async function createSubscription(req, res) {
  try {
    const { error, value } = subscriptionSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const subscription = await ReportSubscription.create({
      ...value,
      createdBy: req.user.id,
    });

    if (subscription.isEnabled) {
      scheduler.scheduleReportSubscription(subscription);
    }

    res.status(201).json({ success: true, data: subscription });
  } catch (error) {
    logger.error(`Create subscription error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to create subscription' });
  }
}

async function updateSubscription(req, res) {
  try {
    const { id } = req.params;
    const { error, value } = subscriptionSchema.validate(req.body, { presence: 'optional' });
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const subscription = await ReportSubscription.findOne({ where: { id, createdBy: req.user.id } });
    if (!subscription) {
      return res.status(404).json({ success: false, error: 'Subscription not found' });
    }

    await subscription.update(value);

    if (value.isEnabled !== undefined || value.cronExpression) {
      scheduler.restartReportSubscription(id);
    }

    res.json({ success: true, data: subscription });
  } catch (error) {
    logger.error(`Update subscription error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to update subscription' });
  }
}

async function deleteSubscription(req, res) {
  try {
    const { id } = req.params;
    const subscription = await ReportSubscription.findOne({ where: { id, createdBy: req.user.id } });

    if (!subscription) {
      return res.status(404).json({ success: false, error: 'Subscription not found' });
    }

    await subscription.destroy();

    res.json({ success: true, message: 'Subscription deleted' });
  } catch (error) {
    logger.error(`Delete subscription error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to delete subscription' });
  }
}

async function executeSubscriptionNow(req, res) {
  try {
    const { id } = req.params;
    const subscription = await ReportSubscription.findOne({ where: { id, createdBy: req.user.id } });

    if (!subscription) {
      return res.status(404).json({ success: false, error: 'Subscription not found' });
    }

    const reportHistory = await scheduler.executeReportSubscription(subscription);

    res.json({ success: true, data: reportHistory });
  } catch (error) {
    logger.error(`Execute subscription error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to execute subscription' });
  }
}

async function listReportHistory(req, res) {
  try {
    const { page = 1, pageSize = 20, subscriptionId, dashboardId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (subscriptionId) where.subscriptionId = subscriptionId;
    if (dashboardId) where.dashboardId = dashboardId;

    const { count, rows } = await ReportHistory.findAndCountAll({
      where,
      include: [
        {
          model: ReportSubscription,
          as: 'subscription',
          where: { createdBy: req.user.id },
          required: false,
        },
        { model: Dashboard, as: 'dashboard', attributes: ['id', 'name'] },
      ],
      offset,
      limit: parseInt(pageSize),
      order: [['createdAt', 'DESC']],
    });

    res.json({
      success: true,
      data: {
        items: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    });
  } catch (error) {
    logger.error(`List report history error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list report history' });
  }
}

async function downloadReport(req, res) {
  try {
    const { id } = req.params;
    const report = await ReportHistory.findOne({
      where: { id },
      include: [{
        model: ReportSubscription,
        as: 'subscription',
        where: { createdBy: req.user.id },
        required: false,
      }],
    });

    if (!report) {
      return res.status(404).json({ success: false, error: 'Report not found' });
    }

    if (new Date() > report.expiresAt) {
      return res.status(410).json({ success: false, error: 'Report has expired' });
    }

    const filePath = path.resolve(report.filePath);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Report file not found' });
    }

    await report.update({ downloadedCount: report.downloadedCount + 1 });

    const contentType = report.reportType === 'pdf'
      ? 'application/pdf'
      : report.reportType === 'png' ? 'image/png' : 'text/html';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  } catch (error) {
    logger.error(`Download report error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to download report' });
  }
}

async function exportDashboardNow(req, res) {
  try {
    const { dashboardId } = req.params;
    const { format = 'pdf', chartId } = req.body;

    const dashboard = await Dashboard.findOne({
      where: { id: dashboardId, createdBy: req.user.id },
    });

    if (!dashboard) {
      return res.status(404).json({ success: false, error: 'Dashboard not found' });
    }

    let report;
    if (chartId) {
      report = await reportGenerator.captureChart(dashboardId, chartId);
      const fs = require('fs');
      const filename = `chart_${chartId}_${Date.now()}.png`;
      const filePath = path.join(config.report.storagePath, filename);
      fs.writeFileSync(filePath, report);
      const stats = fs.statSync(filePath);
      report = { filePath, filename, fileSize: stats.size, type: 'png' };
    } else if (format === 'png') {
      report = await reportGenerator.generatePNG(dashboardId);
    } else {
      report = await reportGenerator.generatePDF(dashboardId);
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + config.report.retentionDays);

    const reportHistory = await ReportHistory.create({
      dashboardId,
      reportType: report.type,
      filePath: report.filePath,
      fileSize: report.fileSize,
      status: 'completed',
      generatedBy: req.user.id,
      expiresAt,
    });

    res.json({ success: true, data: { reportHistory, downloadUrl: `/api/reports/${reportHistory.id}/download` } });
  } catch (error) {
    logger.error(`Export dashboard error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to export dashboard' });
  }
}

module.exports = {
  listSubscriptions,
  getSubscription,
  createSubscription,
  updateSubscription,
  deleteSubscription,
  executeSubscriptionNow,
  listReportHistory,
  downloadReport,
  exportDashboardNow,
};
