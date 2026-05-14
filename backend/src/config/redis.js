const { createClient } = require('redis');
const config = require('./index');
const logger = require('../utils/logger');

let redisClient = null;
let redisSubscriber = null;

const createRedisClient = async (options = {}) => {
  const client = createClient({
    url: config.redis.url,
    ...options,
  });

  client.on('error', (err) => logger.error('Redis Client Error:', err));
  client.on('connect', () => logger.info('Redis Client connected'));
  client.on('reconnecting', () => logger.warn('Redis Client reconnecting...'));

  await client.connect();
  return client;
};

const initRedis = async () => {
  try {
    redisClient = await createRedisClient();
    logger.info('Redis connection established successfully.');
  } catch (error) {
    logger.error('Unable to connect to Redis:', error);
    process.exit(1);
  }
};

const getRedisClient = () => {
  if (!redisClient) {
    throw new Error('Redis client not initialized');
  }
  return redisClient;
};

const getRedisSubscriber = async () => {
  if (!redisSubscriber) {
    redisSubscriber = await createRedisClient();
  }
  return redisSubscriber;
};

const closeRedis = async () => {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
  if (redisSubscriber) {
    await redisSubscriber.quit();
    redisSubscriber = null;
  }
};

module.exports = {
  initRedis,
  getRedisClient,
  getRedisSubscriber,
  closeRedis,
};
