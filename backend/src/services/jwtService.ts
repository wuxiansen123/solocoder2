import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import config from '../config';
import { getRedisClient } from '../config/redis';

export interface TokenPayload {
  userId: string;
  email: string;
  name: string;
}

export const generateAccessToken = (payload: TokenPayload): string => {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.accessExpiresIn,
  });
};

export const generateRefreshToken = (): string => {
  return crypto.randomBytes(64).toString('hex');
};

export const hashToken = (token: string): string => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, 10);
};

export const comparePassword = async (
  password: string,
  hash: string
): Promise<boolean> => {
  return bcrypt.compare(password, hash);
};

export const storeRefreshToken = async (
  userId: string,
  refreshToken: string
): Promise<void> => {
  const redis = await getRedisClient();
  const hashedToken = hashToken(refreshToken);
  const expiresIn = 7 * 24 * 60 * 60;

  await redis.set(`refresh_token:${userId}:${hashedToken}`, userId, {
    EX: expiresIn,
  });
};

export const validateRefreshToken = async (
  userId: string,
  refreshToken: string
): Promise<boolean> => {
  const redis = await getRedisClient();
  const hashedToken = hashToken(refreshToken);
  const stored = await redis.get(`refresh_token:${userId}:${hashedToken}`);
  return stored !== null;
};

export const removeRefreshToken = async (
  userId: string,
  refreshToken: string
): Promise<void> => {
  const redis = await getRedisClient();
  const hashedToken = hashToken(refreshToken);
  await redis.del(`refresh_token:${userId}:${hashedToken}`);
};

export const blacklistAccessToken = async (
  token: string,
  expiresIn: number = 1800
): Promise<void> => {
  const redis = await getRedisClient();
  await redis.set(`token:blacklist:${token}`, 'true', { EX: expiresIn });
};

export const validatePassword = (password: string): { valid: boolean; message?: string } => {
  if (password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one lowercase letter' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one uppercase letter' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one number' };
  }
  return { valid: true };
};
