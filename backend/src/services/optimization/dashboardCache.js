const crypto = require('crypto');
const PQueue = require('p-queue').default || require('p-queue');
const { getRedisClient } = require('../../config/redis');
const { Dashboard, Chart } = require('../../models');
const DataSourceService = require('../dataSourceService');
const { createPipeline, generateQueryHash } = require('./dataPipeline');
const logger = require('../../utils/logger');

const DEFAULT_CONFIG = {
  maxConcurrentRequests: 6,
  lazyLoadDelay: 200,
  cacheTTLMultiplier: 2.0,
  prefetchDistance: 2,
};

class DashboardCacheManager {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.redis = null;
    this.requestQueues = new Map();
  }

  async init() {
    try {
      this.redis = await getRedisClient();
      logger.info('Dashboard cache manager initialized');
    } catch (error) {
      logger.warn(`Redis not available for dashboard cache: ${error.message}`);
    }
  }

  generateCacheKey(dashboardId, params = {}) {
    const hash = crypto
      .createHash('md5')
      .update(`${dashboardId}:${JSON.stringify(params)}`)
      .digest('hex');

    return `dashboard:${dashboardId}:snapshot:${hash}`;
  }

  async getSnapshot(dashboardId, params = {}) {
    if (!this.redis) return null;

    const cacheKey = this.generateCacheKey(dashboardId, params);

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        logger.debug(`Cache HIT for dashboard ${dashboardId}`);
        return JSON.parse(cached);
      }
    } catch (error) {
      logger.warn(`Cache read error: ${error.message}`);
    }

    return null;
  }

  async setSnapshot(dashboardId, snapshot, params = {}, ttlSeconds = 60) {
    if (!this.redis) return false;

    const cacheKey = this.generateCacheKey(dashboardId, params);
    const actualTTL = Math.floor(ttlSeconds * this.config.cacheTTLMultiplier);

    try {
      await this.redis.setEx(
        cacheKey,
        actualTTL,
        JSON.stringify({
          ...snapshot,
          cachedAt: Date.now(),
          ttl: actualTTL,
        })
      );

      logger.debug(`Cache SET for dashboard ${dashboardId}, TTL: ${actualTTL}s`);
      return true;
    } catch (error) {
      logger.warn(`Cache write error: ${error.message}`);
      return false;
    }
  }

  async invalidateDashboard(dashboardId) {
    if (!this.redis) return;

    try {
      const keys = await this.redis.keys(`dashboard:${dashboardId}:snapshot:*`);
      if (keys.length > 0) {
        await this.redis.del(keys);
        logger.debug(`Invalidated ${keys.length} cache entries for dashboard ${dashboardId}`);
      }
    } catch (error) {
      logger.warn(`Cache invalidation error: ${error.message}`);
    }
  }

  async getChartPipelineCache(chartId, queryHash) {
    if (!this.redis) return null;

    const cacheKey = `chart:${chartId}:pipeline:${queryHash}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        logger.debug(`Pipeline cache HIT for chart ${chartId}`);
        return JSON.parse(cached);
      }
    } catch (error) {
      logger.warn(`Pipeline cache read error: ${error.message}`);
    }

    return null;
  }

  async setChartPipelineCache(chartId, queryHash, result, ttlSeconds = 90) {
    if (!this.redis) return false;

    const cacheKey = `chart:${chartId}:pipeline:${queryHash}`;

    try {
      await this.redis.setEx(cacheKey, ttlSeconds, JSON.stringify(result));
      return true;
    } catch (error) {
      logger.warn(`Pipeline cache write error: ${error.message}`);
      return false;
    }
  }
}

class DashboardLoader {
  constructor(cacheManager) {
    this.cache = cacheManager;
    this.loadingQueues = new Map();
  }

  async loadDashboardLite(dashboardId) {
    const dashboard = await Dashboard.findByPk(dashboardId, {
      attributes: ['id', 'name', 'description', 'layout', 'theme', 'refreshInterval', 'isPublic'],
    });

    if (!dashboard) {
      return null;
    }

    const charts = await Chart.findAll({
      where: { dashboardId },
      attributes: ['id', 'title', 'chartType', 'layout'],
      order: [['id', 'ASC']],
    });

    return {
      dashboard: dashboard.toJSON(),
      charts: charts.map(c => c.toJSON()),
      lite: true,
      loadedAt: Date.now(),
    };
  }

  async loadChartData(chart, params = {}) {
    const startTime = Date.now();

    const queryHash = generateQueryHash(chart.id, chart.sqlQuery || '', params);

    const cached = await this.cache.getChartPipelineCache(chart.id, queryHash);
    if (cached) {
      return {
        ...cached,
        fromCache: true,
        loadDuration: Date.now() - startTime,
      };
    }

    const result = await DataSourceService.executeQuery(
      chart.dataSourceId,
      chart.sqlQuery,
      params
    );

    const pipeline = createPipeline({
      chartId: chart.id,
      options: {
        xField: 'timestamp',
        yField: 'value',
        maxPoints: 10000,
        targetPoints: 1000,
      },
    });

    const pipelineResult = await pipeline.process(result.rows || []);

    const finalResult = {
      chartId: chart.id,
      rows: pipelineResult.data,
      metadata: pipelineResult.metadata,
      columnNames: result.columnNames || [],
    };

    await this.cache.setChartPipelineCache(
      chart.id,
      queryHash,
      finalResult,
      (params.refreshInterval || 60) * 1.5
    );

    return {
      ...finalResult,
      fromCache: false,
      loadDuration: Date.now() - startTime,
    };
  }

  async loadChartsInBatches(charts, params = {}, maxConcurrent = 6) {
    const queue = new PQueue({ concurrency: maxConcurrent });
    const results = new Map();
    const errors = new Map();

    const rows = this.groupChartsByRow(charts);

    let batchIndex = 0;
    for (const [rowNumber, rowCharts] of rows) {
      if (batchIndex > 0) {
        await new Promise(r => setTimeout(r, this.cache.config.lazyLoadDelay));
      }

      const batchPromises = rowCharts.map(chart =>
        queue.add(async () => {
          try {
            const data = await this.loadChartData(chart, params);
            results.set(chart.id, data);
            return { chartId: chart.id, success: true };
          } catch (error) {
            errors.set(chart.id, error.message);
            return { chartId: chart.id, success: false, error: error.message };
          }
        })
      );

      await Promise.all(batchPromises);
      batchIndex++;
    }

    return {
      results: Object.fromEntries(results),
      errors: Object.fromEntries(errors),
      total: charts.length,
      successful: results.size,
      failed: errors.size,
    };
  }

  groupChartsByRow(charts) {
    const rows = new Map();

    for (const chart of charts) {
      let rowNumber = 0;

      if (chart.layout && typeof chart.layout.y === 'number') {
        rowNumber = chart.layout.y;
      } else if (chart.layout && chart.layout.gridY !== undefined) {
        rowNumber = chart.layout.gridY;
      }

      if (!rows.has(rowNumber)) {
        rows.set(rowNumber, []);
      }
      rows.get(rowNumber).push(chart);
    }

    const sortedRows = new Map(
      Array.from(rows.entries()).sort((a, b) => a[0] - b[0])
    );

    return sortedRows;
  }

  async loadDashboardFull(dashboardId, params = {}) {
    const startTime = Date.now();

    const cacheSnapshot = await this.cache.getSnapshot(dashboardId, params);

    const liteData = await this.loadDashboardLite(dashboardId);

    if (!liteData) {
      return { error: 'Dashboard not found' };
    }

    if (cacheSnapshot) {
      return {
        ...liteData,
        ...cacheSnapshot,
        fromCache: true,
        totalDuration: Date.now() - startTime,
      };
    }

    const charts = await Chart.findAll({
      where: { dashboardId },
      order: [['id', 'ASC']],
    });

    const batchResult = await this.loadChartsInBatches(
      charts.map(c => c.toJSON()),
      {
        ...params,
        refreshInterval: liteData.dashboard.refreshInterval || 60,
      }
    );

    const snapshot = {
      charts: charts.map(c => ({
        ...c.toJSON(),
        data: batchResult.results[c.id],
      })),
      chartData: batchResult.results,
    };

    await this.cache.setSnapshot(
      dashboardId,
      snapshot,
      params,
      liteData.dashboard.refreshInterval || 60
    );

    return {
      ...liteData,
      ...snapshot,
      fromCache: false,
      loadStats: batchResult,
      totalDuration: Date.now() - startTime,
    };
  }
}

function selectMaterializedView(timeRangeHours) {
  if (timeRangeHours <= 24) {
    return { view: 'raw', granularity: 'raw', description: '原始数据（24小时内）' };
  }

  if (timeRangeHours <= 24 * 30) {
    return { view: 'materialized_hourly_metrics', granularity: 'hourly', description: '小时级聚合（30天内）' };
  }

  return { view: 'materialized_daily_metrics', granularity: 'daily', description: '天级聚合（30天以上）' };
}

module.exports = {
  DashboardCacheManager,
  DashboardLoader,
  selectMaterializedView,
  DEFAULT_CONFIG,
};
