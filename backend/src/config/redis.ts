import { createClient } from 'redis';
import config from '.';

const redisClient = createClient({
  url: `redis://${config.redis.host}:${config.redis.port}`,
  password: config.redis.password,
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));
redisClient.on('connect', () => console.log('Redis Client connected'));

export const connectRedis = async () => {
  await redisClient.connect();
};

export default redisClient;
