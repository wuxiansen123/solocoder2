const NodeCache = require('node-cache');
const logger = require('./logger');

class MultiLevelCache {
  constructor(options = {}) {
    this.localCache = new NodeCache({
      stdTTL: options.localTTL || 30,
      checkperiod: options.checkPeriod || 60,
      useClones: false
    });
    this.l1TTL = options.localTTL || 30;
    this.l2TTL = options.redisTTL || 300;
    this.redisClient = null;
    this.stats = {
      l1Hits: 0,
      l1Misses: 0,
      l2Hits: 0,
      l2Misses: 0,
      sets: 0,
      deletes: 0
    };
    this.cacheNamespace = options.namespace || 'mlc';
    this.invalidationChannel = `${this.cacheNamespace}:invalidation`;
    this.subscriber = null;
    this.instanceId = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  setRedisClient(client) {
    this.redisClient = client;
    this.setupInvalidationListener();
  }

  async setupInvalidationListener() {
    if (!this.redisClient) return;

    try {
      const subscriber = this.redisClient.duplicate();
      if (!subscriber) return;

      await subscriber.subscribe(this.invalidationChannel, (message) => {
        try {
          const data = JSON.parse(message);
          if (data.sender === this.instanceId) return;

          if (data.pattern) {
            const keys = this.localCache.keys();
            const regex = new RegExp(data.pattern);
            for (const key of keys) {
              if (regex.test(key)) {
                this.localCache.del(key);
                logger.debug(`[MultiLevelCache] L1 cache invalidated by pattern: ${key}`);
              }
            }
          } else if (data.keys) {
            for (const key of data.keys) {
              this.localCache.del(key);
              logger.debug(`[MultiLevelCache] L1 cache invalidated: ${key}`);
            }
          }
        } catch (err) {
          logger.warn('[MultiLevelCache] Failed to process invalidation message:', err.message);
        }
      });

      this.subscriber = subscriber;
      logger.info('[MultiLevelCache] Invalidation listener setup complete');
    } catch (err) {
      logger.warn('[MultiLevelCache] Failed to setup invalidation listener:', err.message);
    }
  }

  async broadcastInvalidation(keys) {
    if (!this.redisClient) return;

    try {
      const message = JSON.stringify({
        sender: this.instanceId,
        keys,
        timestamp: Date.now()
      });
      await this.redisClient.publish(this.invalidationChannel, message);
      logger.debug(`[MultiLevelCache] Broadcasted invalidation for: ${keys.join(', ')}`);
    } catch (err) {
      logger.warn('[MultiLevelCache] Failed to broadcast invalidation:', err.message);
    }
  }

  async get(key) {
    const l1Value = this.localCache.get(key);
    if (l1Value !== undefined) {
      this.stats.l1Hits++;
      logger.silly(`[MultiLevelCache] L1 HIT: ${key}`);
      return l1Value;
    }
    this.stats.l1Misses++;

    if (this.redisClient) {
      try {
        const l2Value = await this.redisClient.get(`${this.cacheNamespace}:${key}`);
        if (l2Value !== null) {
          this.stats.l2Hits++;
          const parsed = JSON.parse(l2Value);
          this.localCache.set(key, parsed);
          logger.silly(`[MultiLevelCache] L2 HIT: ${key}`);
          return parsed;
        }
      } catch (err) {
        logger.warn(`[MultiLevelCache] L2 get failed for ${key}:`, err.message);
      }
    }
    this.stats.l2Misses++;
    logger.silly(`[MultiLevelCache] MISS: ${key}`);
    return null;
  }

  async set(key, value, options = {}) {
    const localTTL = options.localTTL || this.l1TTL;
    const redisTTL = options.redisTTL || this.l2TTL;

    this.localCache.set(key, value, localTTL);
    this.stats.sets++;

    if (this.redisClient) {
      try {
        await this.redisClient.set(
          `${this.cacheNamespace}:${key}`,
          JSON.stringify(value),
          { EX: redisTTL }
        );
      } catch (err) {
        logger.warn(`[MultiLevelCache] L2 set failed for ${key}:`, err.message);
      }
    }
  }

  async del(key, broadcast = true) {
    this.localCache.del(key);
    this.stats.deletes++;

    if (this.redisClient) {
      try {
        await this.redisClient.del(`${this.cacheNamespace}:${key}`);
      } catch (err) {
        logger.warn(`[MultiLevelCache] L2 del failed for ${key}:`, err.message);
      }
    }

    if (broadcast) {
      await this.broadcastInvalidation([key]);
    }
  }

  async delPattern(pattern) {
    const keys = this.localCache.keys();
    const regex = new RegExp(pattern);
    const deletedKeys = [];

    for (const key of keys) {
      if (regex.test(key)) {
        this.localCache.del(key);
        deletedKeys.push(key);
      }
    }
    this.stats.deletes += deletedKeys.length;

    if (this.redisClient) {
      try {
        const redisKeys = await this.redisClient.keys(`${this.cacheNamespace}:${pattern}`);
        if (redisKeys.length > 0) {
          await this.redisClient.del(redisKeys);
        }
      } catch (err) {
        logger.warn(`[MultiLevelCache] L2 delPattern failed:`, err.message);
      }
    }

    if (deletedKeys.length > 0) {
      await this.broadcastInvalidation(deletedKeys);
    }

    return deletedKeys;
  }

  async mget(keys) {
    const result = new Map();
    const l2Missing = [];

    for (const key of keys) {
      const l1Value = this.localCache.get(key);
      if (l1Value !== undefined) {
        this.stats.l1Hits++;
        result.set(key, l1Value);
      } else {
        this.stats.l1Misses++;
        l2Missing.push(key);
      }
    }

    if (l2Missing.length > 0 && this.redisClient) {
      try {
        const l2Keys = l2Missing.map(k => `${this.cacheNamespace}:${k}`);
        const l2Values = await this.redisClient.mGet(l2Keys);

        for (let i = 0; i < l2Missing.length; i++) {
          if (l2Values[i] !== null) {
            this.stats.l2Hits++;
            const parsed = JSON.parse(l2Values[i]);
            result.set(l2Missing[i], parsed);
            this.localCache.set(l2Missing[i], parsed);
          } else {
            this.stats.l2Misses++;
          }
        }
      } catch (err) {
        logger.warn('[MultiLevelCache] mget failed:', err.message);
      }
    }

    return result;
  }

  async mset(keyValueMap, options = {}) {
    const entries = Array.from(keyValueMap.entries());

    for (const [key, value] of entries) {
      this.localCache.set(key, value, options.localTTL || this.l1TTL);
    }
    this.stats.sets += entries.length;

    if (this.redisClient && entries.length > 0) {
      try {
        const pipeline = this.redisClient.multi();
        const redisTTL = options.redisTTL || this.l2TTL;

        for (const [key, value] of entries) {
          pipeline.set(
            `${this.cacheNamespace}:${key}`,
            JSON.stringify(value),
            { EX: redisTTL }
          );
        }

        await pipeline.exec();
      } catch (err) {
        logger.warn('[MultiLevelCache] mset failed:', err.message);
      }
    }
  }

  async wrap(key, fetcher, options = {}) {
    const cached = await this.get(key);
    if (cached !== null) {
      return cached;
    }

    const value = await fetcher();
    if (value !== undefined && value !== null) {
      await this.set(key, value, options);
    }

    return value;
  }

  getStats() {
    const totalL1 = this.stats.l1Hits + this.stats.l1Misses;
    const totalL2 = this.stats.l2Hits + this.stats.l2Misses;

    return {
      l1: {
        hits: this.stats.l1Hits,
        misses: this.stats.l1Misses,
        hitRate: totalL1 > 0 ? (this.stats.l1Hits / totalL1 * 100).toFixed(2) + '%' : 'N/A',
        size: this.localCache.keys().length
      },
      l2: {
        hits: this.stats.l2Hits,
        misses: this.stats.l2Misses,
        hitRate: totalL2 > 0 ? (this.stats.l2Hits / totalL2 * 100).toFixed(2) + '%' : 'N/A'
      },
      sets: this.stats.sets,
      deletes: this.stats.deletes,
      instanceId: this.instanceId
    };
  }

  resetStats() {
    this.stats = {
      l1Hits: 0,
      l1Misses: 0,
      l2Hits: 0,
      l2Misses: 0,
      sets: 0,
      deletes: 0
    };
  }

  flushLocal() {
    this.localCache.flushAll();
    logger.info('[MultiLevelCache] Local cache flushed');
  }

  async flushAll() {
    this.flushLocal();

    if (this.redisClient) {
      try {
        const keys = await this.redisClient.keys(`${this.cacheNamespace}:*`);
        if (keys.length > 0) {
          await this.redisClient.del(keys);
        }
      } catch (err) {
        logger.warn('[MultiLevelCache] flushAll failed:', err.message);
      }
    }

    logger.info('[MultiLevelCache] All caches flushed');
  }

  async close() {
    if (this.subscriber) {
      try {
        await this.subscriber.unsubscribe(this.invalidationChannel);
        await this.subscriber.quit();
      } catch (err) {
        logger.warn('[MultiLevelCache] Failed to close subscriber:', err.message);
      }
    }
    this.flushLocal();
  }
}

const globalCache = new MultiLevelCache({
  namespace: 'pm',
  localTTL: 30,
  redisTTL: 300
});

module.exports = {
  MultiLevelCache,
  globalCache
};
