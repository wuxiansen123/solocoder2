const { Op } = require('sequelize');
const PQueue = require('p-queue').default || require('p-queue');
const { AlertRule, AlertEvent, DataSource } = require('../../models');
const { getRedisClient } = require('../../config/redis');
const DataSourceService = require('../dataSourceService');
const notificationService = require('../notificationService');
const config = require('../../config');
const logger = require('../../utils/logger');

const PRIORITY_CONFIG = {
  P0: { interval: 30, concurrency: 10, weight: 100 },
  P1: { interval: 120, concurrency: 5, weight: 50 },
  P2: { interval: 300, concurrency: 2, weight: 10 },
};

const COMPARISON_OPERATORS = {
  gt: (v, t) => Number(v) > Number(t),
  gte: (v, t) => Number(v) >= Number(t),
  lt: (v, t) => Number(v) < Number(t),
  lte: (v, t) => Number(v) <= Number(t),
  eq: (v, t) => Number(v) === Number(t),
  neq: (v, t) => Number(v) !== Number(t),
  change_gt: (v, t) => (v - t) > 0,
  change_lt: (v, t) => (v - t) < 0,
  change_rate_gt: (v, t, p) => p > 0 && ((v - p) / p * 100) > t,
  change_rate_lt: (v, t, p) => p > 0 && ((v - p) / p * 100) < t,
};

class OptimizedAlertEngine {
  constructor() {
    this.queues = {
      P0: new PQueue({ concurrency: PRIORITY_CONFIG.P0.concurrency }),
      P1: new PQueue({ concurrency: PRIORITY_CONFIG.P1.concurrency }),
      P2: new PQueue({ concurrency: PRIORITY_CONFIG.P2.concurrency }),
    };

    this.lastEvaluation = {
      P0: 0,
      P1: 0,
      P2: 0,
    };

    this.queryPlans = new Map();
    this.redis = null;
    this.running = false;
    this.timer = null;
  }

  async init() {
    try {
      this.redis = await getRedisClient();
      await this.warmupQueryPlans();
      this.running = true;
      logger.info('Optimized alert engine initialized');
    } catch (error) {
      logger.error(`Failed to initialize alert engine: ${error.message}`);
    }
  }

  async warmupQueryPlans() {
    logger.info('Warming up query plans...');

    const rules = await AlertRule.findAll({
      where: { isEnabled: true, deletedAt: null },
    });

    let cached = 0;
    for (const rule of rules) {
      try {
        const plan = await this.getQueryPlan(rule);
        if (plan) cached++;
      } catch (error) {
        logger.warn(`Failed to cache plan for rule ${rule.id}: ${error.message}`);
      }
    }

    logger.info(`Query plans warmed up: ${cached}/${rules.length}`);
  }

  async getQueryPlan(rule) {
    if (!this.redis) return null;

    const cacheKey = `alert:rule:${rule.id}:query_plan`;
    let plan = await this.redis.get(cacheKey);

    if (plan) {
      this.queryPlans.set(rule.id, JSON.parse(plan));
      return JSON.parse(plan);
    }

    try {
      const explainQuery = `EXPLAIN ANALYZE ${rule.sqlQuery}`;
      const result = await DataSourceService.executeQuery(
        rule.dataSourceId,
        explainQuery,
        rule.variableValues || {}
      );

      plan = result.rows;

      await this.redis.setEx(cacheKey, 3600, JSON.stringify(plan));
      this.queryPlans.set(rule.id, plan);

      return plan;
    } catch (error) {
      logger.debug(`Failed to explain query for rule ${rule.id}: ${error.message}`);
      return null;
    }
  }

  async run() {
    if (!this.running) return;

    const now = Date.now();
    const promises = [];

    for (const [priority, config] of Object.entries(PRIORITY_CONFIG)) {
      const intervalMs = config.interval * 1000;
      if (now - this.lastEvaluation[priority] >= intervalMs) {
        promises.push(this.evaluatePriorityLevel(priority));
        this.lastEvaluation[priority] = now;
      }
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }
  }

  async evaluatePriorityLevel(priority) {
    logger.debug(`Evaluating ${priority} level rules...`);

    const rules = await AlertRule.findAll({
      where: {
        priorityLevel: priority,
        isEnabled: true,
        deletedAt: null,
      },
      order: [['lastEvaluatedAt', 'ASC']],
    });

    if (rules.length === 0) return;

    logger.info(`Found ${rules.length} ${priority} rules to evaluate`);

    const groupedByDataSource = this.groupRulesByDataSource(rules);
    const queue = this.queues[priority];
    const results = [];

    for (const [dataSourceId, sourceRules] of groupedByDataSource) {
      if (sourceRules.length === 1) {
        results.push(queue.add(() => this.evaluateSingleRule(sourceRules[0])));
      } else {
        results.push(queue.add(() => this.evaluateRulesBatch(dataSourceId, sourceRules)));
      }
    }

    await Promise.all(results);
  }

  groupRulesByDataSource(rules) {
    const groups = new Map();

    for (const rule of rules) {
      if (!groups.has(rule.dataSourceId)) {
        groups.set(rule.dataSourceId, []);
      }
      groups.get(rule.dataSourceId).push(rule);
    }

    return groups;
  }

  async evaluateRulesBatch(dataSourceId, rules) {
    const startTime = Date.now();
    const batchSize = 10;
    const triggeredEvents = [];

    for (let i = 0; i < rules.length; i += batchSize) {
      const batch = rules.slice(i, i + batchSize);

      try {
        const results = await this.executeBatchQuery(dataSourceId, batch);

        for (let j = 0; j < batch.length; j++) {
          const rule = batch[j];
          const result = results[j];

          if (!result) continue;

          const evaluation = await this.evaluateRuleWithResult(rule, result);

          if (evaluation.triggered) {
            triggeredEvents.push({
              rule,
              event: evaluation.event,
              currentValue: evaluation.currentValue,
            });

            await this.sendAlertNotifications(rule, evaluation.event);
          }
        }
      } catch (error) {
        logger.error(`Batch evaluation failed for rules ${batch.map(r => r.id).join(',')}: ${error.message}`);

        for (const rule of batch) {
          try {
            const evaluation = await this.evaluateSingleRule(rule);
            if (evaluation?.triggered) {
              triggeredEvents.push({
                rule,
                event: evaluation.event,
                currentValue: evaluation.currentValue,
              });
            }
          } catch (e) {
            logger.error(`Fallback evaluation failed for rule ${rule.id}: ${e.message}`);
          }
        }
      }
    }

    const duration = Date.now() - startTime;
    logger.info(`Batch evaluation for ${rules.length} rules completed in ${duration}ms, ${triggeredEvents.length} triggered`);

    return triggeredEvents;
  }

  async executeBatchQuery(dataSourceId, rules) {
    const unionQueries = rules.map((rule, idx) => {
      const wrapped = rule.sqlQuery.trim().endsWith(';')
        ? rule.sqlQuery.trim().slice(0, -1)
        : rule.sqlQuery.trim();

      return `SELECT '${rule.id}' as rule_id, * FROM (${wrapped}) as q_${idx}`;
    });

    const unionQuery = unionQueries.join(' UNION ALL ');

    logger.debug(`Executing batch query with ${rules.length} rules`);

    const result = await DataSourceService.executeQuery(dataSourceId, unionQuery, {});

    const results = new Array(rules.length).fill(null);

    for (const row of result.rows || []) {
      const ruleId = row.rule_id;
      const ruleIndex = rules.findIndex(r => r.id === ruleId);

      if (ruleIndex > -1) {
        if (!results[ruleIndex]) {
          results[ruleIndex] = { rows: [] };
        }
        const rowCopy = { ...row };
        delete rowCopy.rule_id;
        results[ruleIndex].rows.push(rowCopy);
      }
    }

    return results;
  }

  async evaluateSingleRule(rule) {
    try {
      if (await this.isInSilencePeriod(rule)) {
        return { triggered: false, reason: 'silence' };
      }

      const result = await DataSourceService.executeQuery(
        rule.dataSourceId,
        rule.sqlQuery,
        rule.variableValues || {}
      );

      return this.evaluateRuleWithResult(rule, result);
    } catch (error) {
      logger.error(`Single rule evaluation failed ${rule.id}: ${error.message}`);
      return { triggered: false, error: error.message };
    }
  }

  async evaluateRuleWithResult(rule, queryResult) {
    await rule.update({ lastEvaluatedAt: new Date() });

    if (!queryResult?.rows || queryResult.rows.length === 0) {
      return { triggered: false, reason: 'no_data' };
    }

    const currentValue = this.extractMetricValue(queryResult.rows, rule.metricField);

    if (currentValue === null || currentValue === undefined) {
      return { triggered: false, reason: 'no_value' };
    }

    let evaluation;
    if (rule.anomalyDetection) {
      evaluation = this.evaluateAnomaly(
        Number(currentValue),
        queryResult.rows.map(r => r[rule.metricField]).filter(v => v !== null),
        rule.anomalyWindowSize,
        Number(rule.anomalySensitivity)
      );
    } else {
      evaluation = this.evaluateThreshold(
        Number(currentValue),
        rule.comparison,
        Number(rule.thresholdValue)
      );
    }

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

      logger.info(`Alert triggered: ${rule.name} (${rule.id}), value: ${currentValue}, threshold: ${rule.thresholdValue}`);

      return {
        triggered: true,
        event,
        rule,
        currentValue,
      };
    }

    return { triggered: false, currentValue };
  }

  extractMetricValue(rows, metricField) {
    if (!rows || rows.length === 0) return null;
    const firstRow = rows[0];

    if (metricField && firstRow[metricField] !== undefined) {
      return firstRow[metricField];
    }

    return firstRow[Object.keys(firstRow)[0]];
  }

  evaluateThreshold(currentValue, comparison, threshold) {
    const fn = COMPARISON_OPERATORS[comparison];
    if (!fn) {
      return { triggered: false, reason: `Unknown comparison: ${comparison}` };
    }

    const triggered = fn(currentValue, threshold);

    return { triggered, currentValue };
  }

  evaluateAnomaly(currentValue, historicalValues, windowSize, sensitivity) {
    if (historicalValues.length < windowSize) {
      return { triggered: false, reason: 'Insufficient data' };
    }

    const recent = historicalValues.slice(-windowSize).map(v => Number(v));
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / recent.length;
    const stdDev = Math.sqrt(variance);

    const upperBound = mean + sensitivity * stdDev;
    const lowerBound = mean - sensitivity * stdDev;

    const triggered = currentValue > upperBound || currentValue < lowerBound;

    return {
      triggered,
      mean,
      stdDev,
      upperBound,
      lowerBound,
      currentValue,
    };
  }

  async isInSilencePeriod(rule) {
    if (!rule.lastTriggeredAt || !rule.silencePeriod) return false;

    const silenceEndTime = new Date(rule.lastTriggeredAt.getTime() + rule.silencePeriod * 60 * 1000);
    return new Date() < silenceEndTime;
  }

  async sendAlertNotifications(rule, event) {
    const channels = rule.notificationChannels || [];
    if (channels.length === 0) return;

    const dashboardUrl = rule.dashboardId
      ? `${config.frontendUrl}/dashboards/${rule.dashboardId}`
      : config.frontendUrl;

    const notificationData = {
      ruleName: rule.name,
      metricName: rule.metricField,
      currentValue: event.triggerValue,
      threshold: event.thresholdValue,
      triggeredAt: event.triggeredAt.toLocaleString('zh-CN'),
      dimensions: Object.keys(event.dimensionValues).length > 0
        ? JSON.stringify(event.dimensionValues)
        : null,
      dashboardUrl,
    };

    const allSuccess = true;

    for (const channel of channels) {
      try {
        await this.sendNotificationWithRetry(channel, notificationData);
      } catch (error) {
        logger.warn(`Notification failed for rule ${rule.id}, channel ${channel.type}: ${error.message}`);
      }
    }

    await event.update({
      notificationStatus: allSuccess ? 'sent' : 'partially_failed',
    });
  }

  async sendNotificationWithRetry(channel, data) {
    const maxRetries = config.alert.notificationRetryCount || 3;
    const delay = config.alert.notificationRetryDelay || 30000;

    for (let i = 0; i < maxRetries; i++) {
      try {
        switch (channel.type) {
          case 'email':
            await notificationService.sendEmail(channel.config?.to || channel.to, `【告警】${data.ruleName}`, data);
            return;
          case 'webhook':
            await notificationService.sendWebhook(channel.config?.url || channel.url, data);
            return;
          case 'dingtalk':
            await notificationService.sendDingTalk(channel.config?.webhookUrl || channel.webhookUrl, data);
            return;
          case 'wechat_robot':
            await notificationService.sendWechatRobot(channel.config?.webhookUrl || channel.webhookUrl, data);
            return;
        }
      } catch (error) {
        if (i < maxRetries - 1) {
          await new Promise(r => setTimeout(r, delay));
        } else {
          throw error;
        }
      }
    }
  }

  start() {
    if (this.timer) return;

    this.init();

    this.timer = setInterval(() => {
      this.run().catch(error => {
        logger.error(`Alert engine run error: ${error.message}`);
      });
    }, 10000);

    logger.info('Optimized alert engine started');
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    logger.info('Optimized alert engine stopped');
  }
}

module.exports = {
  OptimizedAlertEngine,
  PRIORITY_CONFIG,
  COMPARISON_OPERATORS,
};
