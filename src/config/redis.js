const { createClient } = require('redis');
const config = require('./index');
const logger = require('../utils/logger');

let redisClient = null;
let isConnected = false;

const getRedisClient = () => {
  if (!redisClient) {
    const options = {
      socket: {
        host: config.redis.host,
        port: config.redis.port
      },
      database: config.redis.db
    };
    
    if (config.redis.password) {
      options.password = config.redis.password;
    }
    
    redisClient = createClient(options);
  }
  return redisClient;
};

const cacheClient = {
  client: null,
  prefix: config.redis.prefix,

  async connect() {
    if (isConnected) return true;
    
    try {
      const client = getRedisClient();
      this.client = client;
      
      client.on('error', (err) => {
        logger.error('Redis 客户端错误:', err);
        isConnected = false;
      });

      client.on('connect', () => {
        logger.info('✅ Redis 连接成功');
        isConnected = true;
      });

      client.on('end', () => {
        isConnected = false;
        logger.warn('Redis 连接已断开');
      });

      await client.connect();
      return true;
    } catch (error) {
      logger.error('❌ Redis 连接失败:', error);
      isConnected = false;
      throw error;
    }
  },

  async get(key) {
    if (!isConnected || !this.client) return null;
    
    try {
      const prefixedKey = this.prefix + key;
      const value = await this.client.get(prefixedKey);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.warn('Redis 获取失败:', error.message);
      return null;
    }
  },

  async set(key, value, ttlSeconds = 3600) {
    if (!isConnected || !this.client) return false;
    
    try {
      const prefixedKey = this.prefix + key;
      await this.client.set(prefixedKey, JSON.stringify(value), {
        EX: ttlSeconds
      });
      return true;
    } catch (error) {
      logger.warn('Redis 设置失败:', error.message);
      return false;
    }
  },

  async del(key) {
    if (!isConnected || !this.client) return false;
    
    try {
      const prefixedKey = this.prefix + key;
      await this.client.del(prefixedKey);
      return true;
    } catch (error) {
      logger.warn('Redis 删除失败:', error.message);
      return false;
    }
  },

  async exists(key) {
    if (!isConnected || !this.client) return false;
    
    try {
      const prefixedKey = this.prefix + key;
      const result = await this.client.exists(prefixedKey);
      return result === 1;
    } catch (error) {
      logger.warn('Redis exists 失败:', error.message);
      return false;
    }
  },

  async keys(pattern) {
    if (!isConnected || !this.client) return [];
    
    try {
      const prefixedPattern = this.prefix + pattern;
      const keys = await this.client.keys(prefixedPattern);
      return keys.map(k => k.replace(this.prefix, ''));
    } catch (error) {
      logger.warn('Redis keys 失败:', error.message);
      return [];
    }
  },

  async incr(key) {
    if (!isConnected || !this.client) return 0;
    
    try {
      const prefixedKey = this.prefix + key;
      return await this.client.incr(prefixedKey);
    } catch (error) {
      logger.warn('Redis incr 失败:', error.message);
      return 0;
    }
  },

  async expire(key, seconds) {
    if (!isConnected || !this.client) return false;
    
    try {
      const prefixedKey = this.prefix + key;
      await this.client.expire(prefixedKey, seconds);
      return true;
    } catch (error) {
      logger.warn('Redis expire 失败:', error.message);
      return false;
    }
  }
};

const connectRedis = async () => {
  await cacheClient.connect();
  return cacheClient;
};

const disconnectRedis = async () => {
  if (redisClient && isConnected) {
    await redisClient.disconnect();
    isConnected = false;
    logger.info('Redis 连接已关闭');
  }
};

module.exports = {
  redisClient: getRedisClient,
  cacheClient,
  connectRedis,
  disconnectRedis,
  isConnected: () => isConnected
};
