const redisClient = require('../config/redis');
const logger = require('../utils/logger');

const CACHE_TTL = {
  BOARD_CARDS: 30,
  BOARD_RULES: 60,
  USER_PROFILE: 300,
  SEARCH_RESULTS: 10,
};

const CACHE_KEYS = {
  BOARD_WITH_CARDS: (boardId) => `board:${boardId}:withCards`,
  BOARD_RULES: (boardId) => `board:rules:${boardId}`,
  TEAM_RULES: (teamId) => `team:rules:${teamId}`,
  USER: (userId) => `user:${userId}`,
  SEARCH_HISTORY: (userId) => `search:history:${userId}`,
  UPLOAD_DAILY: (userId, date) => `upload:daily:${userId}:${date}`,
};

class CacheService {
  async get(key, defaultValue = null) {
    try {
      if (!redisClient.isOpen) return defaultValue;
      
      const value = await redisClient.get(key);
      if (value === null) return defaultValue;
      
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    } catch (err) {
      logger.error(`Cache get error for key ${key}:`, err);
      return defaultValue;
    }
  }

  async set(key, value, ttl = null) {
    try {
      if (!redisClient.isOpen) return;
      
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      
      if (ttl) {
        await redisClient.set(key, stringValue, { EX: ttl });
      } else {
        await redisClient.set(key, stringValue);
      }
    } catch (err) {
      logger.error(`Cache set error for key ${key}:`, err);
    }
  }

  async delete(key) {
    try {
      if (!redisClient.isOpen) return;
      await redisClient.del(key);
    } catch (err) {
      logger.error(`Cache delete error for key ${key}:`, err);
    }
  }

  async deletePattern(pattern) {
    try {
      if (!redisClient.isOpen) return;
      
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(keys);
      }
    } catch (err) {
      logger.error(`Cache deletePattern error for pattern ${pattern}:`, err);
    }
  }

  async invalidateBoardCache(boardId) {
    await this.delete(CACHE_KEYS.BOARD_WITH_CARDS(boardId));
    await this.delete(CACHE_KEYS.BOARD_RULES(boardId));
    logger.debug(`Invalidated board cache for board ${boardId}`);
  }

  async invalidateTeamCache(teamId) {
    await this.delete(CACHE_KEYS.TEAM_RULES(teamId));
    logger.debug(`Invalidated team cache for team ${teamId}`);
  }

  async getOrSet(key, fetchFn, ttl) {
    const cached = await this.get(key);
    if (cached !== null) {
      logger.debug(`Cache hit for key: ${key}`);
      return cached;
    }

    logger.debug(`Cache miss for key: ${key}`);
    const value = await fetchFn();
    await this.set(key, value, ttl);
    return value;
  }
}

module.exports = {
  cacheService: new CacheService(),
  CACHE_TTL,
  CACHE_KEYS,
};
