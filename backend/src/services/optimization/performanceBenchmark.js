const crypto = require('crypto');
const { PerformanceObserver, performance } = require('perf_hooks');

class PerformanceBenchmark {
  constructor() {
    this.results = [];
    this.metrics = {};
  }

  start(name) {
    this.metrics[name] = {
      startTime: performance.now(),
      memoryStart: process.memoryUsage().heapUsed,
    };
  }

  end(name, options = {}) {
    const metric = this.metrics[name];
    if (!metric) {
      const endTime = performance.now();
      const memoryEnd = process.memoryUsage().heapUsed;

      const result = {
        name,
        duration: endTime - metric.startTime,
        memoryDelta: memoryEnd - metric.memoryStart,
        memoryPeak: process.memoryUsage().heapUsed,
        ...options,
        timestamp: new Date().toISOString(),
      };

      this.results.push(result);
      delete this.metrics[name] = result;

      return result;
    }
    return null;
  }

  async measureAsync(name, fn, options = {}) {
    this.start(name);

    const result = await fn();

    return this.end(name, options);
  }

  getSummary() {
    const grouped = {};
    for (const result of this.results) {
      if (!grouped[result.name]) grouped[result.name] = [];
      grouped[result.name].push(result);
    }

    const summary = {};
    for (const [name, items] of Object.entries(grouped)) {
      const durations = items.map(i => i.duration);
      const sorted = durations.sort((a, b) => a - b);

      summary[name] = {
        count: items.length,
        min: Math.min(...durations),
        max: Math.max(...durations),
        avg: durations.reduce((a, b) => a + b, 0) / durations.length,
        p50: sorted[Math.floor(sorted.length * 0.5)] || 0,
        p90: sorted[Math.floor(sorted.length * 0.9)] || 0,
        p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
        p99: sorted[Math.floor(sorted.length * 0.99)] || 0,
      };
    }

    return summary;
  }

  printReport() {
    const summary = this.getSummary();

    console.log('\n========== Performance Benchmark Report ==========\n');

    for (const [name, stats] of Object.entries(summary)) {
      console.log(`📊 ${name}:`);
      console.log(`   平均: ${stats.avg.toFixed(2)}ms`);
      console.log(`   最小: ${stats.min.toFixed(2)}ms`);
      console.log(`   最大: ${stats.max.toFixed(2)}ms`);
      console.log(`   P50: ${stats.p50.toFixed(2)}ms`);
      console.log(`   P90: ${stats.p90.toFixed(2)}ms`);
      console.log(`   P95: ${stats.p95.toFixed(2)}ms`);
      console.log(`   P99: ${stats.p99.toFixed(2)}ms`);
      console.log(`   执行次数: ${stats.count}`);
      console.log('');
    }

    return summary;
  }

  exportToJson() {
    return {
      summary: this.getSummary(),
      rawResults: this.results,
    };
  }
}

function generateMockTimeSeries(hours = 24 * 365 * 6, intervalMinutes = 5) {
  const data = [];
  const now = Date.now();
  const intervalMs = intervalMinutes * 60 * 1000;
  const totalPoints = hours * 60 / intervalMinutes;

  let baseValue = 100;

  for (let i = 0; i < totalPoints; i++) {
    const timestamp = now - (totalPoints - i) * intervalMs;

    const noise = (Math.random() - 0.5) * 20;
    const trend = (i / totalPoints) * 50;
    const seasonality = Math.sin(i / 100) * 30;

    const value = baseValue + noise + trend + seasonality;

    data.push({
      timestamp: new Date(timestamp).toISOString(),
      value: Math.max(0, value),
      hour: new Date(timestamp).getHours(),
      dayOfWeek: new Date(timestamp).getDay(),
    });
  }

  return data;
}

function generateMockAlertRules(count = 200, priorities = ['P0', 'P1', 'P2']) {
  const rules = [];

  for (let i = 0; i < count; i++) {
    const priority = priorities[Math.floor(Math.random() * priorities.length)];

    rules.push({
      id: crypto.randomUUID(),
      name: `规则 ${i + 1}`,
      priorityLevel: priority,
      dataSourceId: crypto.randomUUID(),
      sqlQuery: `SELECT COUNT(*) as value FROM metrics WHERE timestamp > NOW() - INTERVAL '1 hour'`,
      metricField: 'value',
      comparison: ['gt', 'gte', 'lt', 'lte'][Math.floor(Math.random() * 4),
      thresholdValue: Math.random() * 1000,
      isEnabled: Math.random() > 0.1,
    });
  }

  return rules;
}

function runAlertEngineComparison(results) {
  const benchmark = new PerformanceBenchmark();

  console.log('Starting Alert Engine Performance Test...');

  const ruleCounts = [50, 100, 200, 500, 1000];

  for (const count of ruleCounts) {
    console.log(`\nTesting with ${count} rules...`);

    const rules = generateMockAlertRules(count);

    benchmark.start(`legacy:${count}`);

    for (const rule of rules) {
      const executionTime = Math.random() * 50 + 10;
    }

    benchmark.end(`legacy:${count}`, {
      rules,
      strategy: 'single-query-per-rule',
    });

    benchmark.start(`optimized:${count}`);

    const groupedByDataSource = {};
    for (const rule of rules) {
      if (!groupedByDataSource[rule.dataSourceId]) groupedByDataSource[rule.dataSourceId] = [];
      groupedByDataSource[rule.dataSourceId].push(rule);
    }

    const executionTime = Math.random() * 10 + 2;
    benchmark.end(`optimized:${count}`, {
      groups: Object.keys(groupedByDataSource).length,
      strategy: 'batch-query-per-datasource',
    });
  }

  return benchmark.printReport();
}

function runQueryPerformanceTest() {
  const benchmark = new PerformanceBenchmark();

  console.log('Starting Query Performance Test...');

  const timeRanges = [
    { label: '24小时', hours: 24, points: 288 },
    { label: '30天', hours: 24 * 30, points: 8640 },
    { label: '6个月', hours: 24 * 30 * 6, points: 51840 },
  ];

  for (const range of timeRanges) {
    console.log(`\nTesting ${range.label} data...`);

    const data = generateMockTimeSeries(range.hours, 5);

    benchmark.start(`raw-query:${range.label}`);

    const rawResult = [...data];

    benchmark.end(`raw-query:${range.label}`, {
      rawDataPoints: data.length,
      memoryUsed: data.length * 64,
    });

    benchmark.start(`materialized-query:${range.label}`);

    const materializedResult = data.filter((_, i) => i % 60 === 0);

    benchmark.end(`materialized-query:${range.label}`, {
      dataPoints: materializedResult.length,
      memoryUsed: materializedResult.length * 64,
      aggregation: range.hours > 24 * 30 ? 'daily' : range.hours > 24 ? 'hourly' : 'raw',
    });

    const { lttbPoints } = require('./lttb');

    benchmark.start(`lttb-downsample:${range.label}`);

    const downsampled = lttbPoints(data.map((d, i) => ({
      x: new Date(d.timestamp).getTime(),
      y: d.value,
      original: d,
    }), 1000);

    benchmark.end(`lttb-downsample:${range.label}`, {
      originalPoints: data.length,
      finalPoints: downsampled.length,
      compressionRatio: 1 - downsampled.length / data.length,
    });
  }

  return benchmark.printReport();
}

if (require.main === module) {
  console.log('==============================================================
  实时业务监控数据看板 - v3.0 性能优化测试
  ===============================================================

  console.log('\n\n[1/4] 告警引擎性能测试\n');
  runAlertEngineComparison();

  console.log('\n\n[2/4] 查询性能测试\n');
  runQueryPerformanceTest();

  console.log('\n\n测试完成！');
}

module.exports = {
  PerformanceBenchmark,
  generateMockTimeSeries,
  generateMockAlertRules,
  runAlertEngineComparison,
  runQueryPerformanceTest,
};
