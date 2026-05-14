const { Op } = require('sequelize');
const { AlertRule, AlertEvent, NotificationChannel } = require('../models');
const DataSourceService = require('./dataSourceService');
const notificationService = require('./notificationService');
const config = require('../config');
const logger = require('../utils/logger');

const COMPARISON_OPERATORS = {
  gt: (value, threshold) => Number(value) > Number(threshold),
  gte: (value, threshold) => Number(value) >= Number(threshold),
  lt: (value, threshold) => Number(value) < Number(threshold),
  lte: (value, threshold) => Number(value) <= Number(threshold),
  eq: (value, threshold) => Number(value) === Number(threshold),
  neq: (value, threshold) => Number(value) !== Number(threshold),
  change_gt: (value, threshold) => (value - threshold) > 0,
  change_lt: (value, threshold) => (value - threshold) < 0,
  change_rate_gt: (value, threshold, prevValue) => prevValue > 0 && ((value - prevValue) / prevValue * 100) > threshold,
  change_rate_lt: (value, threshold, prevValue) => prevValue > 0 && ((value - prevValue) / prevValue * 100) < threshold,
};

function calculateMovingAverage(data, windowSize) {
  if (data.length < windowSize) return null;
  const recent = data.slice(-windowSize);
  return recent.reduce((sum, v) => sum + Number(v), 0) / windowSize;
}

function calculateStandardDeviation(data, mean) {
  if (data.length === 0) return 0;
  const squaredDiffs = data.map((v) => Math.pow(Number(v) - mean, 2));
  return Math.sqrt(squaredDiffs.reduce((sum, v) => sum + v, 0) / data.length);
}

function evaluateThreshold(currentValue, comparison, threshold, prevValue = null) {
  if (currentValue === null || currentValue === undefined) {
    return { triggered: false, reason: 'No current value' };
  }

  const fn = COMPARISON_OPERATORS[comparison];
  if (!fn) {
    return { triggered: false, reason: `Unknown comparison: ${comparison}` };
  }

  if (comparison.startsWith('change_rate')) {
    const triggered = fn(currentValue, threshold, prevValue);
    const changeRate = prevValue > 0 ? ((currentValue - prevValue) / prevValue * 100) : null;
    return { triggered, currentValue, changeRate };
  }

  const triggered = fn(currentValue, threshold);
  return { triggered, currentValue };
}

function evaluateAnomaly(currentValue, historicalValues, windowSize, sensitivity) {
  if (historicalValues.length < windowSize) {
    return { triggered: false, reason: 'Insufficient historical data' };
  }

  const mean = calculateMovingAverage(historicalValues, windowSize);
  const stdDev = calculateStandardDeviation(historicalValues, mean);
  const upperBound = mean + sensitivity * stdDev;
  const lowerBound = mean - sensitivity * stdDev;

  const isAnomaly = currentValue > upperBound || currentValue < lowerBound;

  return {
    triggered: isAnomaly,
    mean,
    stdDev,
    upperBound,
    lowerBound,
    currentValue,
  };
}

async function executeRuleQuery(rule) {
  try {
    const result = await DataSourceService.executeQuery(
      rule.dataSourceId,
      rule.sqlQuery,
      rule.variableValues || {}
    );
    return result;
  } catch (error) {
    logger.error(`Failed to execute query for rule ${rule.id}: ${error.message}`);
    return null;
  }
}

function extractMetricValue(rows, metricField) {
  if (!rows || rows.length === 0) return null;
  const firstRow = rows[0];
  return firstRow[metricField] ?? firstRow[Object.keys(firstRow)[0]];
}

async function isInSilencePeriod(rule) {
  if (!rule.lastTriggeredAt || !rule.silencePeriod) return false;
  const silenceEndTime = new Date(rule.lastTriggeredAt.getTime() + rule.silencePeriod * 60 * 1000);
  return new Date() < silenceEndTime;
}

async function evaluateAlertRule(rule) {
  logger.debug(`Evaluating alert rule: ${rule.name} (${rule.id})`);

  if (!rule.isEnabled) {
    return { evaluated: false, reason: 'Rule disabled' };
  }

  if (await isInSilencePeriod(rule)) {
    logger.debug(`Rule ${rule.id} is in silence period, skipping`);
    return { evaluated: false, reason: 'In silence period' };
  }

  const queryResult = await executeRuleQuery(rule);
  if (!queryResult) {
    return { evaluated: false, reason: 'Query execution failed' };
  }

  const currentValue = extractMetricValue(queryResult.rows, rule.metricField);

  let evaluation;
  if (rule.anomalyDetection) {
    const historicalRows = queryResult.rows;
    const historicalValues = historicalRows
      .map((row) => row[rule.metricField])
      .filter((v) => v !== null && v !== undefined);

    evaluation = evaluateAnomaly(
      Number(currentValue),
      historicalValues,
      rule.anomalyWindowSize,
      Number(rule.anomalySensitivity)
    );
  } else {
    evaluation = evaluateThreshold(
      Number(currentValue),
      rule.comparison,
      Number(rule.thresholdValue),
      null
    );
  }

  await rule.update({ lastEvaluatedAt: new Date() });

  if (evaluation.triggered) {
    const event = await AlertEvent.create({
      alertRuleId: rule.id,
      triggerValue: currentValue,
      thresholdValue: rule.thresholdValue,
      comparison: rule.comparison,
      metricContext: {
        mean: evaluation.mean,
        stdDev: evaluation.stdDev,
        upperBound: evaluation.upperBound,
        lowerBound: evaluation.lowerBound,
      },
      dimensionValues: {},
      status: 'firing',
      notificationStatus: 'pending',
    });

    await rule.update({ lastTriggeredAt: new Date() });

    logger.info(`Alert triggered: ${rule.name}, value: ${currentValue}, threshold: ${rule.thresholdValue}`);

    return {
      evaluated: true,
      triggered: true,
      event,
      rule,
      currentValue,
    };
  }

  return { evaluated: true, triggered: false };
}

async function sendAlertNotifications(alertRule, alertEvent) {
  const channels = alertRule.notificationChannels || [];
  if (channels.length === 0) {
    logger.warn(`No notification channels configured for rule ${alertRule.id}`);
    return;
  }

  const dashboardUrl = alertRule.dashboardId
    ? `${config.frontendUrl}/dashboards/${alertRule.dashboardId}`
    : config.frontendUrl;

  const notificationData = {
    ruleName: alertRule.name,
    metricName: alertRule.metricField,
    currentValue: alertEvent.triggerValue,
    threshold: alertEvent.thresholdValue,
    triggeredAt: alertEvent.triggeredAt.toLocaleString('zh-CN'),
    dimensions: Object.keys(alertEvent.dimensionValues).length > 0
      ? JSON.stringify(alertEvent.dimensionValues)
      : null,
    dashboardUrl,
  };

  const webhookPayload = {
    ruleName: alertRule.name,
    metricName: alertRule.metricField,
    currentValue: alertEvent.triggerValue,
    threshold: alertEvent.thresholdValue,
    triggeredAt: alertEvent.triggeredAt.toISOString(),
    dashboardUrl,
    alertEventId: alertEvent.id,
  };

  const results = [];
  let allSuccess = true;

  for (const channel of channels) {
    let result;

    switch (channel.type) {
      case 'email':
        result = await notificationService.sendWithRetry(
          notificationService.sendEmail,
          [channel.config?.to || channel.to, `【告警】${alertRule.name}`, notificationData],
          config.alert.notificationRetryCount,
          config.alert.notificationRetryDelay
        );
        break;

      case 'webhook':
        result = await notificationService.sendWithRetry(
          notificationService.sendWebhook,
          [channel.config?.url || channel.url, webhookPayload],
          config.alert.notificationRetryCount,
          config.alert.notificationRetryDelay
        );
        break;

      case 'dingtalk':
        result = await notificationService.sendWithRetry(
          notificationService.sendDingTalk,
          [channel.config?.webhookUrl || channel.webhookUrl, notificationData],
          config.alert.notificationRetryCount,
          config.alert.notificationRetryDelay
        );
        break;

      case 'wechat_robot':
        result = await notificationService.sendWithRetry(
          notificationService.sendWechatRobot,
          [channel.config?.webhookUrl || channel.webhookUrl, notificationData],
          config.alert.notificationRetryCount,
          config.alert.notificationRetryDelay
        );
        break;

      default:
        result = { success: false, error: `Unknown channel type: ${channel.type}` };
    }

    results.push({ type: channel.type, ...result });
    if (!result.success) allSuccess = false;
  }

  await alertEvent.update({
    notificationStatus: allSuccess ? 'sent' : results.some((r) => r.success) ? 'partially_failed' : 'failed',
    notificationError: JSON.stringify(results),
    notificationAttempts: config.alert.notificationRetryCount,
  });

  return results;
}

async function runAlertEvaluation() {
  logger.info('Starting alert evaluation cycle...');

  const now = new Date();
  const rules = await AlertRule.findAll({
    where: {
      isEnabled: true,
      deletedAt: null,
    },
  });

  logger.info(`Found ${rules.length} active alert rules`);

  const dashboardAlerts = new Map();

  for (const rule of rules) {
    const evaluation = await evaluateAlertRule(rule);

    if (evaluation.triggered) {
      await sendAlertNotifications(rule, evaluation.event);

      const key = rule.dashboardId || 'global';
      if (!dashboardAlerts.has(key)) {
        dashboardAlerts.set(key, []);
      }
      dashboardAlerts.get(key).push({
        rule,
        event: evaluation.event,
        currentValue: evaluation.currentValue,
      });
    }
  }

  logger.info(`Alert evaluation cycle completed`);

  return {
    totalRules: rules.length,
    triggeredAlerts: Array.from(dashboardAlerts.values()).reduce((sum, arr) => sum + arr.length, 0),
    dashboardCount: dashboardAlerts.size,
  };
}

module.exports = {
  evaluateAlertRule,
  runAlertEvaluation,
  evaluateThreshold,
  evaluateAnomaly,
  sendAlertNotifications,
  COMPARISON_OPERATORS,
};
