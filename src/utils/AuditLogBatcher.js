const logger = require('./logger');
const { AuditLog, AuditLogArchive } = require('../models');

class AuditLogBatcher {
  constructor(options = {}) {
    this.buffer = [];
    this.maxBatchSize = options.maxBatchSize || 100;
    this.flushInterval = options.flushInterval || 500;
    this.archiveDays = options.archiveDays || 30;
    this.flushTimer = null;
    this.isFlushing = false;
    this.stats = {
      buffered: 0,
      flushed: 0,
      dropped: 0,
      batches: 0,
      lastFlushAt: null
    };
    this.maxBufferSize = options.maxBufferSize || 10000;
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000;

    this.start();
  }

  start() {
    this.flushTimer = setInterval(() => {
      if (this.buffer.length > 0 && !this.isFlushing) {
        this.flush();
      }
    }, this.flushInterval);

    process.on('SIGINT', () => this.gracefulShutdown());
    process.on('SIGTERM', () => this.gracefulShutdown());

    logger.info(`[AuditLogBatcher] Started with batchSize=${this.maxBatchSize}, interval=${this.flushInterval}ms`);
  }

  async gracefulShutdown() {
    logger.info('[AuditLogBatcher] Starting graceful shutdown...');
    this.stop();
    if (this.buffer.length > 0) {
      await this.flush();
    }
    logger.info(`[AuditLogBatcher] Shutdown complete. Stats:`, this.stats);
  }

  stop() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  log(record) {
    if (!record) {
      return;
    }

    if (this.buffer.length >= this.maxBufferSize) {
      this.stats.dropped++;
      logger.warn('[AuditLogBatcher] Buffer overflow, dropping record');
      return;
    }

    this.buffer.push({
      ...record,
      created_at: new Date()
    });
    this.stats.buffered++;

    if (this.buffer.length >= this.maxBatchSize) {
      setImmediate(() => this.flush());
    }
  }

  async flush() {
    if (this.isFlushing || this.buffer.length === 0) {
      return;
    }

    this.isFlushing = true;
    const batch = [...this.buffer];
    this.buffer = [];

    try {
      await this.flushBatchWithRetry(batch);
      this.stats.flushed += batch.length;
      this.stats.batches++;
      this.stats.lastFlushAt = new Date();
      logger.silly(`[AuditLogBatcher] Flushed ${batch.length} records`);
    } catch (error) {
      logger.error(`[AuditLogBatcher] Failed to flush batch:`, error.message);
      this.stats.dropped += batch.length;
    } finally {
      this.isFlushing = false;
    }
  }

  async flushBatchWithRetry(batch) {
    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        await AuditLog.bulkCreate(batch);
        return;
      } catch (error) {
        if (attempt === this.retryAttempts) {
          throw error;
        }
        logger.warn(`[AuditLogBatcher] Retry ${attempt}/${this.retryAttempts} after error:`, error.message);
        await this.delay(this.retryDelay * attempt);
      }
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async archiveOldLogs() {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.archiveDays);

      const { Op } = require('sequelize');

      const oldLogs = await AuditLog.findAll({
        where: {
          created_at: { [Op.lt]: cutoffDate }
        },
        limit: 1000
      });

      if (oldLogs.length === 0) {
        logger.info('[AuditLogBatcher] No old logs to archive');
        return { archived: 0 };
      }

      const archiveData = oldLogs.map(log => ({
        ...log.toJSON(),
        archived_at: new Date()
      }));

      await AuditLogArchive.bulkCreate(archiveData);

      const idsToDelete = oldLogs.map(log => log.id);
      await AuditLog.destroy({
        where: { id: { [Op.in]: idsToDelete } }
      });

      logger.info(`[AuditLogBatcher] Archived ${oldLogs.length} logs`);
      return { archived: oldLogs.length };
    } catch (error) {
      logger.error('[AuditLogBatcher] Archive failed:', error.message);
      throw error;
    }
  }

  async getArchiveStats() {
    const { Op } = require('sequelize');

    const [hotCount, coldCount] = await Promise.all([
      AuditLog.count(),
      AuditLogArchive.count()
    ]);

    return {
      hotLogs: hotCount,
      coldLogs: coldCount,
      totalLogs: hotCount + coldCount
    };
  }

  getStats() {
    return {
      ...this.stats,
      currentBufferSize: this.buffer.length,
      isFlushing: this.isFlushing
    };
  }

  getBufferSize() {
    return this.buffer.length;
  }
}

const globalBatcher = new AuditLogBatcher({
  maxBatchSize: 100,
  flushInterval: 500,
  maxBufferSize: 10000,
  archiveDays: 30
});

module.exports = {
  AuditLogBatcher,
  globalBatcher
};
