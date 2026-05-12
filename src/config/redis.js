const { createClient } = require('redis');
const config = require('./index');
const logger = require('../utils/logger');

const redisClient = createClient({
  url: `redis://${config.redis.host}:${config.redis.port}`,
  password: config.redis.password,
  database: config.redis.db
});

const cacheClient = {
  client: redisClient,
  prefix: config.redis.prefix,

  async connect() {
    try {
      redisClient.on('error', (err) => {
        logger.error('Redis 客户端错误:', err);
      });

      redisClient.on('connect', () => {
        logger.info('✅ Redis 连接成功');
      });

      await redisClient.connect();
      return true;
    } catch (error) {
      logger.error('❌ Redis 连接失败:', error);
      throw error;
    }
  },

  async get(key) {
    const prefixedKey = this.prefix + key;
    const value = await redisClient.get(prefixedKey);
    return value ? JSON.parse(value) : null;
  },

  async set(key, value, ttlSeconds = 3600) {
    const prefixedKey = this.prefix + key;
    await redisClient.set(prefixedKey, JSON.stringify(value), {
      EX: ttlSeconds
    });
  },

  async del(key) {
    const prefixedKey = this.prefix + key;
    await redisClient.del(prefixedKey);
  },

  async exists(key) {
    const prefixedKey = this.prefix + key;
    const result = await redisClient.exists(prefixedKey);
    return result === 1;
  },

  async keys(pattern) {
    const prefixedPattern = this.prefix + pattern;
    return redisClient.keys(prefixedPattern);
  }
};

const connectRedis = async () => {
  await cacheClient.connect();
};

module.exports = {
  redisClient,
  cacheClient,
  connectRedis
};
