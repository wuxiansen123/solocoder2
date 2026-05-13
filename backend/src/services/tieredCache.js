const Redis = require('ioredis');
const logger = require('../utils/logger');

class TieredCache {
  constructor() {
    this.memoryCache = new Map();
    this.memoryCacheTTL = new Map();
    this.memoryMaxSize = 1000;
    this.redis = null;
    this.isConnected = false;
  }

  async init(redisConfig = null) {
    try {
      if (redisConfig || process.env.REDIS_URL) {
        this.redis = new Redis(redisConfig || process.env.REDIS_URL);
        
        this.redis.on('connect', () => {
          this.isConnected = true;
          logger.info('Redis cache connected');
        });

        this.redis.on('error', (error) => {
          this.isConnected = false;
          logger.error('Redis connection error:', error);
        });

        this.redis.on('close', () => {
          this.isConnected = false;
          logger.warn('Redis connection closed');
        });
      } else {
        logger.warn('Redis not configured, using memory cache only');
      }
    } catch (error) {
      logger.error('Failed to initialize Redis cache:', error);
    }
  }

  async get(key, { fromMemory = true, fromRedis = true } = {}) {
    const now = Date.now();

    if (fromMemory) {
      const ttl = this.memoryCacheTTL.get(key);
      if (ttl && ttl < now) {
        this.memoryCache.delete(key);
        this.memoryCacheTTL.delete(key);
      } else if (this.memoryCache.has(key)) {
        try {
          return JSON.parse(this.memoryCache.get(key));
        } catch {
          return this.memoryCache.get(key);
        }
      }
    }

    if (fromRedis && this.isConnected && this.redis) {
      try {
        const data = await this.redis.get(key);
        if (data) {
          if (fromMemory) {
            this.setToMemory(key, data, 30 * 1000);
          }
          try {
            return JSON.parse(data);
          } catch {
            return data;
          }
        }
      } catch (error) {
        logger.error('Redis get error:', error);
      }
    }

    return null;
  }

  async set(key, value, options = {}) {
    const { ttl = 60 * 1000, toMemory = true, toRedis = true } = options;
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);

    if (toMemory) {
      this.setToMemory(key, serialized, ttl);
    }

    if (toRedis && this.isConnected && this.redis) {
      try {
        const ttlSeconds = Math.ceil(ttl / 1000);
        await this.redis.set(key, serialized, 'EX', ttlSeconds);
      } catch (error) {
        logger.error('Redis set error:', error);
      }
    }
  }

  setToMemory(key, value, ttl) {
    if (this.memoryCache.size >= this.memoryMaxSize) {
      const keys = this.memoryCache.keys();
      for (let i = 0; i < 100 && i < this.memoryCache.size; i++) {
        const oldestKey = keys.next().value;
        this.memoryCache.delete(oldestKey);
        this.memoryCacheTTL.delete(oldestKey);
      }
    }

    this.memoryCache.set(key, value);
    this.memoryCacheTTL.set(key, Date.now() + ttl);
  }

  async del(key, { fromMemory = true, fromRedis = true } = {}) {
    if (fromMemory) {
      this.memoryCache.delete(key);
      this.memoryCacheTTL.delete(key);
    }

    if (fromRedis && this.isConnected && this.redis) {
      try {
        await this.redis.del(key);
      } catch (error) {
        logger.error('Redis delete error:', error);
      }
    }
  }

  async delByPattern(pattern) {
    if (this.isConnected && this.redis) {
      try {
        const keys = await this.redis.keys(pattern);
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
        
        for (const key of this.memoryCache.keys()) {
          if (this.matchPattern(key, pattern)) {
            this.memoryCache.delete(key);
            this.memoryCacheTTL.delete(key);
          }
        }
      } catch (error) {
        logger.error('Redis delete pattern error:', error);
      }
    }
  }

  matchPattern(key, pattern) {
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(key);
  }

  async flush() {
    this.memoryCache.clear();
    this.memoryCacheTTL.clear();

    if (this.isConnected && this.redis) {
      try {
        await this.redis.flushall();
      } catch (error) {
        logger.error('Redis flush error:', error);
      }
    }
  }

  getStats() {
    return {
      memoryCacheSize: this.memoryCache.size,
      memoryCacheMaxSize: this.memoryMaxSize,
      redisConnected: this.isConnected,
    };
  }

  async close() {
    if (this.redis) {
      await this.redis.quit();
      this.isConnected = false;
    }
    this.memoryCache.clear();
    this.memoryCacheTTL.clear();
  }
}

module.exports = new TieredCache();
