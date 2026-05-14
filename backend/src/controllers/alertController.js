const Joi = require('joi');
const { Op } = require('sequelize');
const { AlertRule, AlertEvent, Dashboard, Chart, DataSource } = require('../models');
const authMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

const alertRuleSchema = Joi.object({
  name: Joi.string().max(200).required(),
  description: Joi.string().allow('', null),
  dataSourceId: Joi.string().uuid().required(),
  chartId: Joi.string().uuid().allow(null),
  dashboardId: Joi.string().uuid().allow(null),
  sqlQuery: Joi.string().required(),
  variableValues: Joi.object().default({}),
  metricField: Joi.string().max(100).required(),
  comparison: Joi.string().valid(
    'gt', 'gte', 'lt', 'lte', 'eq', 'neq',
    'change_gt', 'change_lt', 'change_rate_gt', 'change_rate_lt'
  ).required(),
  thresholdValue: Joi.number().required(),
  thresholdUnit: Joi.string().valid('absolute', 'percentage').default('absolute'),
  evaluationInterval: Joi.number().integer().min(1).default(5),
  silencePeriod: Joi.number().integer().min(0).default(30),
  notificationChannels: Joi.array().items(Joi.object()).default([]),
  isEnabled: Joi.boolean().default(true),
  anomalyDetection: Joi.boolean().default(false),
  anomalyWindowSize: Joi.number().integer().default(24),
  anomalySensitivity: Joi.number().default(2.0),
});

async function listAlertRules(req, res) {
  try {
    const { page = 1, pageSize = 20, dashboardId, isEnabled } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { createdBy: req.user.id };
    if (dashboardId) where.dashboardId = dashboardId;
    if (isEnabled !== undefined) where.isEnabled = isEnabled === 'true';

    const { count, rows } = await AlertRule.findAndCountAll({
      where,
      include: [
        { model: Dashboard, as: 'dashboard', attributes: ['id', 'name'] },
        { model: Chart, as: 'chart', attributes: ['id', 'title'] },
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
    logger.error(`List alert rules error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list alert rules' });
  }
}

async function getAlertRule(req, res) {
  try {
    const { id } = req.params;
    const rule = await AlertRule.findOne({
      where: { id, createdBy: req.user.id },
      include: [
        { model: Dashboard, as: 'dashboard' },
        { model: Chart, as: 'chart' },
        { model: DataSource, as: 'dataSource' },
      ],
    });

    if (!rule) {
      return res.status(404).json({ success: false, error: 'Alert rule not found' });
    }

    res.json({ success: true, data: rule });
  } catch (error) {
    logger.error(`Get alert rule error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get alert rule' });
  }
}

async function createAlertRule(req, res) {
  try {
    const { error, value } = alertRuleSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const rule = await AlertRule.create({
      ...value,
      createdBy: req.user.id,
    });

    res.status(201).json({ success: true, data: rule });
  } catch (error) {
    logger.error(`Create alert rule error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to create alert rule' });
  }
}

async function updateAlertRule(req, res) {
  try {
    const { id } = req.params;
    const { error, value } = alertRuleSchema.validate(req.body, { presence: 'optional' });
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const rule = await AlertRule.findOne({ where: { id, createdBy: req.user.id } });
    if (!rule) {
      return res.status(404).json({ success: false, error: 'Alert rule not found' });
    }

    await rule.update(value);

    res.json({ success: true, data: rule });
  } catch (error) {
    logger.error(`Update alert rule error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to update alert rule' });
  }
}

async function deleteAlertRule(req, res) {
  try {
    const { id } = req.params;
    const rule = await AlertRule.findOne({ where: { id, createdBy: req.user.id } });

    if (!rule) {
      return res.status(404).json({ success: false, error: 'Alert rule not found' });
    }

    await rule.destroy();

    res.json({ success: true, message: 'Alert rule deleted' });
  } catch (error) {
    logger.error(`Delete alert rule error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to delete alert rule' });
  }
}

async function toggleAlertRule(req, res) {
  try {
    const { id } = req.params;
    const { isEnabled } = req.body;

    const rule = await AlertRule.findOne({ where: { id, createdBy: req.user.id } });
    if (!rule) {
      return res.status(404).json({ success: false, error: 'Alert rule not found' });
    }

    await rule.update({ isEnabled });

    res.json({ success: true, data: rule });
  } catch (error) {
    logger.error(`Toggle alert rule error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to toggle alert rule' });
  }
}

async function listAlertEvents(req, res) {
  try {
    const { page = 1, pageSize = 20, alertRuleId, status, startDate, endDate } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (alertRuleId) where.alertRuleId = alertRuleId;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.triggeredAt = {};
      if (startDate) where.triggeredAt[Op.gte] = new Date(startDate);
      if (endDate) where.triggeredAt[Op.lte] = new Date(endDate);
    }

    const { count, rows } = await AlertEvent.findAndCountAll({
      where,
      include: [{
        model: AlertRule,
        as: 'alertRule',
        where: { createdBy: req.user.id },
        attributes: ['id', 'name'],
      }],
      offset,
      limit: parseInt(pageSize),
      order: [['triggeredAt', 'DESC']],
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
    logger.error(`List alert events error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list alert events' });
  }
}

async function getAlertEvent(req, res) {
  try {
    const { id } = req.params;
    const event = await AlertEvent.findOne({
      where: { id },
      include: [{
        model: AlertRule,
        as: 'alertRule',
        where: { createdBy: req.user.id },
      }],
    });

    if (!event) {
      return res.status(404).json({ success: false, error: 'Alert event not found' });
    }

    res.json({ success: true, data: event });
  } catch (error) {
    logger.error(`Get alert event error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get alert event' });
  }
}

async function acknowledgeAlertEvent(req, res) {
  try {
    const { id } = req.params;
    const event = await AlertEvent.findOne({
      where: { id },
      include: [{
        model: AlertRule,
        as: 'alertRule',
        where: { createdBy: req.user.id },
      }],
    });

    if (!event) {
      return res.status(404).json({ success: false, error: 'Alert event not found' });
    }

    await event.update({
      status: 'acknowledged',
      acknowledgedBy: req.user.id,
      acknowledgedAt: new Date(),
    });

    res.json({ success: true, data: event });
  } catch (error) {
    logger.error(`Acknowledge alert event error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to acknowledge alert' });
  }
}

async function resolveAlertEvent(req, res) {
  try {
    const { id } = req.params;
    const event = await AlertEvent.findOne({
      where: { id },
      include: [{
        model: AlertRule,
        as: 'alertRule',
        where: { createdBy: req.user.id },
      }],
    });

    if (!event) {
      return res.status(404).json({ success: false, error: 'Alert event not found' });
    }

    await event.update({
      status: 'resolved',
      resolvedAt: new Date(),
    });

    res.json({ success: true, data: event });
  } catch (error) {
    logger.error(`Resolve alert event error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to resolve alert' });
  }
}

async function getAlertStats(req, res) {
  try {
    const { period = '24h' } = req.query;
    const periodMap = {
      '1h': 60 * 60 * 1000,
      '6h': 6 * 60 * 60 * 1000,
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
    };
    const since = new Date(Date.now() - (periodMap[period] || periodMap['24h']));

    const userRules = await AlertRule.findAll({
      where: { createdBy: req.user.id },
      attributes: ['id'],
    });
    const ruleIds = userRules.map((r) => r.id);

    const totalEvents = await AlertEvent.count({
      where: { alertRuleId: { [Op.in]: ruleIds }, triggeredAt: { [Op.gte]: since } },
    });

    const firingEvents = await AlertEvent.count({
      where: { alertRuleId: { [Op.in]: ruleIds }, status: 'firing' },
    });

    const activeRules = await AlertRule.count({
      where: { createdBy: req.user.id, isEnabled: true },
    });

    res.json({
      success: true,
      data: {
        totalEvents,
        firingEvents,
        activeRules,
        period,
      },
    });
  } catch (error) {
    logger.error(`Get alert stats error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get alert stats' });
  }
}

module.exports = {
  listAlertRules,
  getAlertRule,
  createAlertRule,
  updateAlertRule,
  deleteAlertRule,
  toggleAlertRule,
  listAlertEvents,
  getAlertEvent,
  acknowledgeAlertEvent,
  resolveAlertEvent,
  getAlertStats,
};
