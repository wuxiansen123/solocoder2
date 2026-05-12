const assert = require('assert');
const PerformanceMonitor = require('../../src/utils/PerformanceMonitor');

describe('PerformanceMonitor', function() {
  describe('Timer Operations', function() {
    it('should create timer and measure time', function(done) {
      const timer = PerformanceMonitor.createTimer('test_op');

      setTimeout(() => {
        const result = timer.end();

        assert.ok(result.duration >= 10);
        assert.strictEqual(result.operation, 'test_op');
        assert.ok(result.startTime);
        assert.ok(result.endTime);
        done();
      }, 15);
    });

    it('should record operation duration', function(done) {
      const monitor = new PerformanceMonitor();

      const start = Date.now();
      setTimeout(() => {
        const duration = Date.now() - start;
        monitor.recordOperation('test_record', duration);

        const stats = monitor.getOperationStats('test_record');
        assert.ok(stats.count >= 1);
        assert.ok(stats.mean >= 0);
        done();
      }, 10);
    });

    it('should handle invalid operation name in getStats', function() {
      const monitor = new PerformanceMonitor();
      const stats = monitor.getOperationStats('nonexistent');

      assert.strictEqual(stats.count, 0);
      assert.strictEqual(stats.min, 0);
      assert.strictEqual(stats.max, 0);
    });
  });

  describe('Percentile Calculation', function() {
    let monitor;

    beforeEach(function() {
      monitor = new PerformanceMonitor();

      for (let i = 1; i <= 100; i++) {
        monitor.recordOperation('percentile_test', i);
      }
    });

    it('should calculate P50 correctly', function() {
      const stats = monitor.getOperationStats('percentile_test');

      assert.ok(stats.p50 >= 45 && stats.p50 <= 55);
    });

    it('should calculate P95 correctly', function() {
      const stats = monitor.getOperationStats('percentile_test');

      assert.ok(stats.p95 >= 90 && stats.p95 <= 100);
    });

    it('should calculate P99 correctly', function() {
      const stats = monitor.getOperationStats('percentile_test');

      assert.ok(stats.p99 >= 95 && stats.p99 <= 100);
    });

    it('should calculate mean correctly', function() {
      const stats = monitor.getOperationStats('percentile_test');

      assert.ok(stats.mean >= 40 && stats.mean <= 60);
    });
  });

  describe('Slow Query Detection', function() {
    it('should detect slow queries', function() {
      let alertTriggered = false;

      const monitor = new PerformanceMonitor({
        slowQueryThreshold: 100,
        onSlowQuery: () => { alertTriggered = true; }
      });

      monitor.recordSlowQuery('SELECT * FROM large_table', 200, '/api/test', ['stack:1', 'stack:2']);

      assert.ok(alertTriggered);

      const slowQueries = monitor.getSlowQueries();
      assert.strictEqual(slowQueries.length, 1);
      assert.strictEqual(slowQueries[0].sql, 'SELECT * FROM large_table');
    });

    it('should not detect normal queries as slow', function() {
      let alertTriggered = false;

      const monitor = new PerformanceMonitor({
        slowQueryThreshold: 100,
        onSlowQuery: () => { alertTriggered = true; }
      });

      monitor.recordSlowQuery('SELECT * FROM small_table', 50, '/api/test', []);

      assert.strictEqual(alertTriggered, false);
    });

    it('should limit slow query history', function() {
      const monitor = new PerformanceMonitor({
        slowQueryThreshold: 10,
        maxSlowQueries: 5
      });

      for (let i = 0; i < 10; i++) {
        monitor.recordSlowQuery(`Query ${i}`, 20, '/api/test', []);
      }

      const slowQueries = monitor.getSlowQueries();
      assert.strictEqual(slowQueries.length, 5);
      assert.ok(slowQueries[0].sql.includes('Query 5'));
    });
  });

  describe('SLA Monitoring', function() {
    let monitor;

    beforeEach(function() {
      monitor = new PerformanceMonitor();

      monitor.addSLA('api_get_tasks', { p99: 200, p95: 100, target: 0.999 });
      monitor.addSLA('api_get_projects', { p99: 500, p95: 200, target: 0.99 });
    });

    it('should add SLA targets', function() {
      const slas = monitor.getSLAs();
      assert.strictEqual(Object.keys(slas).length, 2);
      assert.ok(slas['api_get_tasks']);
      assert.ok(slas['api_get_projects']);
    });

    it('should track minute stats', function() {
      monitor.addMinuteStat('api_get_tasks', 50);
      monitor.addMinuteStat('api_get_tasks', 100);
      monitor.addMinuteStat('api_get_tasks', 150);

      const stats = monitor.getAllMinuteStats();
      const taskStats = stats['api_get_tasks'];

      assert.ok(taskStats);
      assert.strictEqual(taskStats.count, 3);
      assert.strictEqual(taskStats.min, 50);
      assert.strictEqual(taskStats.max, 150);
    });

    it('should calculate SLA status correctly', function() {
      const monitor2 = new PerformanceMonitor();
      monitor2.addSLA('api_test', { p99: 200, p95: 100, target: 0.99 });

      for (let i = 0; i < 50; i++) {
        monitor2.addMinuteStat('api_test', 50);
      }

      const status = monitor2.getSLAStatus();
      assert.ok(status['api_test']);
    });
  });

  describe('Global Instance', function() {
    it('should have global monitor instance', function() {
      assert.ok(PerformanceMonitor.globalMonitor);
      assert.strictEqual(typeof PerformanceMonitor.globalMonitor.recordOperation, 'function');
    });
  });

  describe('Statistics Collection', function() {
    it('should return correct statistics', function() {
      const monitor = new PerformanceMonitor();

      for (let i = 0; i < 10; i++) {
        monitor.recordOperation('stat_test', i * 10);
      }

      monitor.recordSlowQuery('Slow Query 1', 1000, '/api', []);

      const stats = monitor.getStatistics();

      assert.ok(stats.totalOperations >= 10);
      assert.ok(stats.operations['stat_test']);
      assert.ok(stats.slowQueries.length >= 1);
    });
  });
});
