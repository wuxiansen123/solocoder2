const logger = require('./logger');
const { publishNotification } = require('../config/rabbitmq');

class PerformanceMonitor {
  constructor(options = {}) {
    this.histograms = new Map();
    this.operationStats = new Map();
    this.slowQueries = [];
    this.slowQueryThreshold = options.slowQueryThreshold || 500;
    this.slaThresholds = {
      p50: options.slaP50 || 100,
      p95: options.slaP95 || 300,
      p99: options.slaP99 || 500
    };
    this.maxSlowQueries = options.maxSlowQueries || 1000;
    this.alertEnabled = options.alertEnabled !== false;
    this.alertCooldown = options.alertCooldown || 60000;
    this.lastAlertTime = new Map();
    this.metricsAggregation = new Map();

    this.startStatsInterval();
  }

  startStatsInterval() {
    setInterval(() => {
      this.aggregateMinuteStats();
    }, 60000);
  }

  createTimer(operationName) {
    const startTime = process.hrtime.bigint();

    return {
      end: () => {
        const endTime = process.hrtime.bigint();
        const durationNanos = endTime - startTime;
        const durationMs = Number(durationNanos) / 1000000;
        this.recordOperation(operationName, durationMs);
        return durationMs;
      }
    };
  }

  async measure(operationName, fn) {
    const timer = this.createTimer(operationName);
    try {
      const result = await fn();
      timer.end();
      return result;
    } catch (error) {
      timer.end();
      throw error;
    }
  }

  recordOperation(operationName, durationMs) {
    if (!this.operationStats.has(operationName)) {
      this.operationStats.set(operationName, {
        durations: [],
        count: 0,
        totalDuration: 0,
        minDuration: Infinity,
        maxDuration: 0,
        lastMinute: {
          durations: [],
          startTime: Date.now()
        }
      });
    }

    const stats = this.operationStats.get(operationName);
    stats.durations.push(durationMs);
    stats.count++;
    stats.totalDuration += durationMs;
    stats.minDuration = Math.min(stats.minDuration, durationMs);
    stats.maxDuration = Math.max(stats.maxDuration, durationMs);

    if (durationMs > this.slowQueryThreshold) {
      this.recordSlowQuery(operationName, durationMs);
    }

    stats.lastMinute.durations.push(durationMs);

    if (stats.durations.length > 10000) {
      stats.durations = stats.durations.slice(-5000);
    }
  }

  recordSlowQuery(operationName, durationMs, details = {}) {
    const slowQuery = {
      operationName,
      durationMs,
      timestamp: new Date(),
      details
    };

    this.slowQueries.push(slowQuery);

    if (this.slowQueries.length > this.maxSlowQueries) {
      this.slowQueries.shift();
    }

    logger.warn(`[SlowQuery] ${operationName} took ${durationMs.toFixed(2)}ms (threshold: ${this.slowQueryThreshold}ms)`, details);

    if (this.alertEnabled && durationMs > this.slowQueryThreshold * 2) {
      this.triggerSlowQueryAlert(slowQuery);
    }
  }

  triggerSlowQueryAlert(slowQuery) {
    const cooldownKey = `slow_query:${slowQuery.operationName}`;
    const lastAlert = this.lastAlertTime.get(cooldownKey);
    const now = Date.now();

    if (!lastAlert || (now - lastAlert) > this.alertCooldown) {
      this.lastAlertTime.set(cooldownKey, now);

      logger.error(`[SLOW_QUERY_ALERT] ${slowQuery.operationName} - ${slowQuery.durationMs.toFixed(2)}ms`);

      publishNotification({
        type: 'system_alert',
        userId: null,
        title: '系统性能告警 - 慢查询',
        content: `操作 ${slowQuery.operationName} 执行时间 ${slowQuery.durationMs.toFixed(2)}ms 超过阈值 ${this.slowQueryThreshold}ms`,
        data: {
          alertType: 'slow_query',
          operation: slowQuery.operationName,
          duration: slowQuery.durationMs,
          threshold: this.slowQueryThreshold,
          details: slowQuery.details
        }
      });
    }
  }

  getOperationStats(operationName) {
    const stats = this.operationStats.get(operationName);
    if (!stats || stats.durations.length === 0) {
      return null;
    }

    const sorted = [...stats.durations].sort((a, b) => a - b);
    const count = sorted.length;

    return {
      operationName,
      count: stats.count,
      min: stats.minDuration,
      max: stats.maxDuration,
      avg: stats.totalDuration / count,
      p50: this.percentile(sorted, 50),
      p95: this.percentile(sorted, 95),
      p99: this.percentile(sorted, 99),
      totalDuration: stats.totalDuration
    };
  }

  getAllStats() {
    const result = {};
    for (const [name] of this.operationStats) {
      result[name] = this.getOperationStats(name);
    }
    return result;
  }

  percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  aggregateMinuteStats() {
    const now = Date.now();

    for (const [operationName, stats] of this.operationStats) {
      const minuteData = stats.lastMinute;

      if (minuteData.durations.length === 0) continue;

      const sorted = [...minuteData.durations].sort((a, b) => a - b);
      const count = sorted.length;
      const total = sorted.reduce((a, b) => a + b, 0);

      const minuteKey = Math.floor(minuteData.startTime / 60000);

      if (!this.metricsAggregation.has(operationName)) {
        this.metricsAggregation.set(operationName, []);
      }

      const aggregation = this.metricsAggregation.get(operationName);
      aggregation.push({
        minute: minuteKey,
        count,
        avg: total / count,
        p50: this.percentile(sorted, 50),
        p95: this.percentile(sorted, 95),
        p99: this.percentile(sorted, 99)
      });

      if (aggregation.length > 60) {
        aggregation.shift();
      }

      const p99 = this.percentile(sorted, 99);
      if (p99 > this.slaThresholds.p99) {
        this.triggerSLAAlert(operationName, 'p99', p99, this.slaThresholds.p99);
      }

      const p95 = this.percentile(sorted, 95);
      if (p95 > this.slaThresholds.p95) {
        this.triggerSLAAlert(operationName, 'p95', p95, this.slaThresholds.p95);
      }

      stats.lastMinute = {
        durations: [],
        startTime: now
      };
    }
  }

  triggerSLAAlert(operationName, metric, actual, threshold) {
    const cooldownKey = `sla:${operationName}:${metric}`;
    const lastAlert = this.lastAlertTime.get(cooldownKey);
    const now = Date.now();

    if (!lastAlert || (now - lastAlert) > this.alertCooldown) {
      this.lastAlertTime.set(cooldownKey, now);

      logger.error(`[SLA_ALERT] ${operationName} ${metric}: ${actual.toFixed(2)}ms > ${threshold}ms`);

      publishNotification({
        type: 'system_alert',
        userId: null,
        title: '系统性能告警 - SLA 违约',
        content: `接口 ${operationName} 的 ${metric} 延迟 ${actual.toFixed(2)}ms 超过 SLA 阈值 ${threshold}ms`,
        data: {
          alertType: 'sla_breach',
          operation: operationName,
          metric,
          actual,
          threshold
        }
      });
    }
  }

  getSLAStatus() {
    const status = {
      overall: 'healthy',
      operations: [],
      violations: []
    };

    for (const [operationName, aggregations] of this.metricsAggregation) {
      if (aggregations.length === 0) continue;

      const latest = aggregations[aggregations.length - 1];

      const opStatus = {
        name: operationName,
        p50: latest.p50,
        p95: latest.p95,
        p99: latest.p99,
        status: 'healthy'
      };

      if (latest.p99 > this.slaThresholds.p99) {
        opStatus.status = 'critical';
        status.overall = 'critical';
        status.violations.push({
          operation: operationName,
          metric: 'p99',
          actual: latest.p99,
          threshold: this.slaThresholds.p99
        });
      } else if (latest.p95 > this.slaThresholds.p95) {
        opStatus.status = 'warning';
        if (status.overall === 'healthy') {
          status.overall = 'warning';
        }
      }

      status.operations.push(opStatus);
    }

    return status;
  }

  getRecentSlowQueries(limit = 100) {
    return this.slowQueries.slice(-limit).reverse();
  }

  getSlowQueryStats() {
    const byOperation = new Map();

    for (const q of this.slowQueries) {
      if (!byOperation.has(q.operationName)) {
        byOperation.set(q.operationName, { count: 0, totalDuration: 0, maxDuration: 0 });
      }
      const stats = byOperation.get(q.operationName);
      stats.count++;
      stats.totalDuration += q.durationMs;
      stats.maxDuration = Math.max(stats.maxDuration, q.durationMs);
    }

    const result = [];
    for (const [name, stats] of byOperation) {
      result.push({
        operationName: name,
        count: stats.count,
        avgDuration: stats.totalDuration / stats.count,
        maxDuration: stats.maxDuration
      });
    }

    return result.sort((a, b) => b.count - a.count);
  }

  checkSLA(operationName) {
    const stats = this.getOperationStats(operationName);
    if (!stats) {
      return { inSLA: true, reason: 'no_data' };
    }

    const violations = [];

    if (stats.p50 > this.slaThresholds.p50) {
      violations.push({
        metric: 'p50',
        actual: stats.p50,
        threshold: this.slaThresholds.p50
      });
    }

    if (stats.p95 > this.slaThresholds.p95) {
      violations.push({
        metric: 'p95',
        actual: stats.p95,
        threshold: this.slaThresholds.p95
      });
    }

    if (stats.p99 > this.slaThresholds.p99) {
      violations.push({
        metric: 'p99',
        actual: stats.p99,
        threshold: this.slaThresholds.p99
      });
    }

    return {
      inSLA: violations.length === 0,
      violations,
      stats
    };
  }

  reset() {
    this.operationStats.clear();
    this.slowQueries = [];
    this.metricsAggregation.clear();
    this.lastAlertTime.clear();
    logger.info('[PerformanceMonitor] Reset all metrics');
  }
}

const globalMonitor = new PerformanceMonitor({
  slowQueryThreshold: 500,
  slaP50: 100,
  slaP95: 300,
  slaP99: 500,
  alertEnabled: true
});

module.exports = {
  PerformanceMonitor,
  globalMonitor
};
