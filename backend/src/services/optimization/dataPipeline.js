const crypto = require('crypto');
const { lttbPoints, calculateDataMetrics, downsampleByTime } = require('./lttb');
const { sequelize } = require('../../config/database');
const logger = require('../../utils/logger');

const MAX_DATAPOINTS = 10000;
const TARGET_DATAPOINTS = 1000;

const DEFAULT_PIPELINE = [
  'parseTypes',
  'sortByX',
  'resample',
  'fillNulls',
];

function parseTimestamp(value) {
  if (!value) return null;

  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    const ts = new Date(value);
    if (!isNaN(ts.getTime())) return ts.toISOString();
  }
  if (typeof value === 'number') {
    return new Date(value).toISOString();
  }

  return null;
}

function parseNumber(value) {
  if (value === null || value === undefined) return null;

  const num = Number(value);
  if (isNaN(num)) return null;

  return Math.round(num * 1000000000) / 1000000000;
}

const transforms = {
  parseTypes: (data, options = {}) => {
    const startTime = Date.now();
    const { xField = 'timestamp', yField = 'value' } = options;

    const transformed = data.map((row) => {
      const result = { ...row };

      Object.keys(result).forEach((key) => {
        const value = result[key];

        if (key.toLowerCase().includes('time') ||
            key.toLowerCase().includes('date') ||
            key === xField) {
          const parsed = parseTimestamp(value);
          if (parsed !== null) result[key] = parsed;
        } else if (typeof value === 'string' && !isNaN(Number(value))) {
          result[key] = parseNumber(value);
        } else if (typeof value === 'number') {
          result[key] = parseNumber(value);
        }
      });

      return result;
    });

    return {
      data: transformed,
      duration: Date.now() - startTime,
    };
  },

  sortByX: (data, options = {}) => {
    const startTime = Date.now();
    const { xField = 'timestamp' } = options;

    const sorted = [...data].sort((a, b) => {
      const valA = a[xField];
      const valB = b[xField];

      if (!valA || !valB) return 0;

      const tsA = new Date(valA).getTime();
      const tsB = new Date(valB).getTime();

      if (!isNaN(tsA) && !isNaN(tsB)) {
        return tsA - tsB;
      }

      return String(valA).localeCompare(String(valB));
    });

    return {
      data: sorted,
      duration: Date.now() - startTime,
    };
  },

  resample: (data, options = {}) => {
    const startTime = Date.now();
    const {
      maxPoints = MAX_DATAPOINTS,
      targetPoints = TARGET_DATAPOINTS,
      xField = 'timestamp',
      yField = 'value',
      downsample = 'lttb',
    } = options;

    if (data.length <= maxPoints) {
      return {
        data,
        duration: Date.now() - startTime,
        compressed: false,
      };
    }

    let resampled;

    if (downsample === 'lttb') {
      const points = data.map((row, idx) => {
        const x = row[xField] ? new Date(row[xField]).getTime() : idx;
        const y = parseNumber(row[yField]) || 0;
        return { x, y, original: row };
      });

      const sampled = lttbPoints(points, targetPoints);
      resampled = sampled.map((p) => p.original || p);
    } else if (downsample === 'grid') {
      const points = data.map((row) => {
        const y = parseNumber(row[yField]);
        return { y, original: row };
      });
      const { downsampleGrid } = require('./lttb');
      const sampled = downsampleGrid(points, targetPoints);
      resampled = sampled.map((p) => p.original || p);
    } else if (downsample === 'time') {
      const points = data.map((row) => ({
        timestamp: row[xField],
        value: parseNumber(row[yField]),
        original: row,
      }));

      const totalHours = data.length > 0
        ? (new Date(data[data.length - 1][xField]) - new Date(data[0][xField])) / (1000 * 60 * 60)
        : 24;

      let intervalMs;
      if (totalHours > 24 * 365) {
        intervalMs = 24 * 60 * 60 * 1000;
      } else if (totalHours > 24 * 30) {
        intervalMs = 6 * 60 * 60 * 1000;
      } else if (totalHours > 24 * 7) {
        intervalMs = 60 * 60 * 1000;
      } else {
        intervalMs = 5 * 60 * 1000;
      }

      const aggregated = downsampleByTime(points, intervalMs);
      resampled = aggregated;
    } else {
      const step = Math.ceil(data.length / targetPoints);
      resampled = data.filter((_, idx) => idx % step === 0);
    }

    return {
      data: resampled,
      duration: Date.now() - startTime,
      compressed: true,
      compressionRatio: (1 - resampled.length / data.length) * 100,
    };
  },

  fillNulls: (data, options = {}) => {
    const startTime = Date.now();
    const {
      yField = 'value',
      xField = 'timestamp',
      method = 'linear',
    } = options;

    if (data.length < 3) {
      return {
        data,
        duration: Date.now() - startTime,
        filledCount: 0,
      };
    }

    let filledCount = 0;
    const filled = [];

    for (let i = 0; i < data.length; i++) {
      const row = { ...data[i] };
      const value = row[yField];

      if (value === null || value === undefined || value === '') {
        filledCount++;

        const prevIdx = findPrevValid(data, i, yField);
        const nextIdx = findNextValid(data, i, yField);

        if (prevIdx !== null && nextIdx !== null) {
          if (method === 'linear') {
            const prevVal = parseNumber(data[prevIdx][yField]);
            const nextVal = parseNumber(data[nextIdx][yField]);
            const prevX = new Date(data[prevIdx][xField]).getTime();
            const nextX = new Date(data[nextIdx][xField]).getTime();
            const currX = new Date(row[xField]).getTime();

            const ratio = (currX - prevX) / (nextX - prevX);
            row[yField] = prevVal + (nextVal - prevVal) * ratio;
          } else if (method === 'last') {
            row[yField] = parseNumber(data[prevIdx][yField]);
          } else {
            row[yField] = 0;
          }
        } else if (prevIdx !== null) {
          row[yField] = parseNumber(data[prevIdx][yField]);
        } else if (nextIdx !== null) {
          row[yField] = parseNumber(data[nextIdx][yField]);
        } else {
          row[yField] = 0;
        }
      }

      filled.push(row);
    }

    return {
      data: filled,
      duration: Date.now() - startTime,
      filledCount,
    };
  },

  downsample: (data, options = {}) => {
    const startTime = Date.now();
    const { threshold = TARGET_DATAPOINTS } = options;

    if (data.length <= threshold) {
      return { data, duration: Date.now() - startTime, compressed: false };
    }

    const sampled = lttbPoints(data, threshold);

    return {
      data: sampled,
      duration: Date.now() - startTime,
      compressed: true,
      compressionRatio: (1 - sampled.length / data.length) * 100,
    };
  },
};

function findPrevValid(data, startIndex, yField) {
  for (let i = startIndex - 1; i >= 0; i--) {
    const val = data[i][yField];
    if (val !== null && val !== undefined && val !== '' && !isNaN(Number(val))) {
      return i;
    }
  }
  return null;
}

function findNextValid(data, startIndex, yField) {
  for (let i = startIndex + 1; i < data.length; i++) {
    const val = data[i][yField];
    if (val !== null && val !== undefined && val !== '' && !isNaN(Number(val))) {
      return i;
    }
  }
  return null;
}

function generateQueryHash(chartId, query, params = {}) {
  const hash = crypto
    .createHash('sha256')
    .update(`${chartId}:${query}:${JSON.stringify(params)}`)
    .digest('hex');
  return hash;
}

class DataPipeline {
  constructor(options = {}) {
    this.pipeline = options.pipeline || DEFAULT_PIPELINE;
    this.options = options.options || {};
    this.metrics = [];
  }

  addStep(stepName) {
    if (transforms[stepName]) {
      this.pipeline.push(stepName);
    }
  }

  removeStep(stepName) {
    const idx = this.pipeline.indexOf(stepName);
    if (idx > -1) this.pipeline.splice(idx, 1);
  }

  async process(data) {
    let currentData = data;
    const startTime = Date.now();
    const beforeMetrics = calculateDataMetrics(currentData);
    const steps = [];

    logger.debug(`Starting data pipeline with ${currentData.length} rows`);

    for (const stepName of this.pipeline) {
      const transform = transforms[stepName];
      if (!transform) {
        logger.warn(`Unknown transform step: ${stepName}, skipping`);
        continue;
      }

      const stepStartTime = Date.now();
      const result = transform(currentData, this.options);

      steps.push({
        step: stepName,
        duration: result.duration,
        inputSize: currentData.length,
        outputSize: result.data.length,
        compressed: result.compressed || false,
        compressionRatio: result.compressionRatio || 0,
        filledCount: result.filledCount || 0,
      });

      currentData = result.data;

      logger.debug(`Pipeline step ${stepName}: ${steps[steps.length - 1].duration}ms, ${steps[steps.length - 1].inputSize} -> ${steps[steps.length - 1].outputSize} rows`);
    }

    const afterMetrics = calculateDataMetrics(currentData);
    const totalDuration = Date.now() - startTime;

    const pipelineResult = {
      data: currentData,
      metadata: {
        totalDuration,
        beforeMetrics,
        afterMetrics,
        steps,
        compressionRatio: beforeMetrics.count > 0
          ? (1 - afterMetrics.count / beforeMetrics.count) * 100
          : 0,
      },
    };

    await this.recordMetrics(pipelineResult);

    return pipelineResult;
  }

  async recordMetrics(result) {
    try {
      const { metadata } = result;

      await sequelize.query(`
        INSERT INTO performance_metrics (
          id, metric_type, operation_name, resource_id, resource_type,
          duration_ms, input_size, output_size, compression_ratio,
          memory_peak_bytes, metadata, success, created_at
        ) VALUES (
          uuid_generate_v4(),
          'data_pipeline',
          'transform',
          $1, 'chart',
          $2, $3, $4, $5,
          $6, $7, true, NOW()
        )
      `, {
        bind: [
          this.options.chartId || null,
          metadata.totalDuration,
          metadata.beforeMetrics.count,
          metadata.afterMetrics.count,
          metadata.compressionRatio,
          process.memoryUsage?.().heapUsed || 0,
          JSON.stringify({ steps: metadata.steps }),
        ],
      });
    } catch (error) {
      logger.warn(`Failed to record pipeline metrics: ${error.message}`);
    }
  }
}

function createPipeline(options = {}) {
  return new DataPipeline(options);
}

module.exports = {
  DataPipeline,
  createPipeline,
  transforms,
  DEFAULT_PIPELINE,
  generateQueryHash,
  parseTimestamp,
  parseNumber,
  MAX_DATAPOINTS,
  TARGET_DATAPOINTS,
};
