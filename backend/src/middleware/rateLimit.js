const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const redisClient = require('../config/redis');
const logger = require('../utils/logger');

const loginLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
    prefix: 'rate_limit:login:',
  }),
  windowMs: 1 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: '登录请求过于频繁，请1分钟后重试',
  },
  handler: (req, res, next, options) => {
    logger.warn(`Rate limit exceeded for login: ${req.ip}`);
    res.status(429).json(options.message);
  },
});

const apiLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
    prefix: 'rate_limit:api:',
  }),
  windowMs: 1 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    if (req.user?.id) {
      return `user:${req.user.id}`;
    }
    return `ip:${req.ip}`;
  },
  message: {
    success: false,
    error: '请求过于频繁，请稍后重试',
  },
  handler: (req, res, next, options) => {
    const key = req.user?.id
      ? `user:${req.user.id}`
      : `ip:${req.ip}`;
    logger.warn(`Rate limit exceeded for API: ${key}`);
    res.status(429).json(options.message);
  },
});

module.exports = {
  loginLimiter,
  apiLimiter,
};
