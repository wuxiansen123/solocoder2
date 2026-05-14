import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config';
import { AppError } from './errorHandler';
import { getRedisClient } from '../config/redis';
import { User, TeamMember } from '../models';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('No token provided', 401);
    }

    const token = authHeader.split(' ')[1];

    const decoded = jwt.verify(token, config.jwt.secret) as {
      userId: string;
      email: string;
      name: string;
    };

    const redis = await getRedisClient();
    const isBlacklisted = await redis.get(`token:blacklist:${token}`);

    if (isBlacklisted) {
      throw new AppError('Token has been revoked', 401);
    }

    const user = await User.findOne({
      where: { id: decoded.userId, is_active: true },
      attributes: ['id', 'email', 'name'],
    });

    if (!user) {
      throw new AppError('User not found', 401);
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
    };

    next();
  } catch (error) {
    next(error);
  }
};

export const verifySocketToken = async (token: string) => {
  try {
    const decoded = jwt.verify(token, config.jwt.secret) as {
      userId: string;
      email: string;
      name: string;
    };

    const user = await User.findOne({
      where: { id: decoded.userId, is_active: true },
      attributes: ['id', 'email', 'name'],
    });

    if (!user) {
      throw new AppError('User not found', 401);
    }

    const redis = await getRedisClient();
    const isBlacklisted = await redis.get(`token:blacklist:${token}`);

    if (isBlacklisted) {
      throw new AppError('Token has been revoked', 401);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
    };
  } catch (error) {
    throw new AppError('Invalid token', 401);
  }
};

export const requireTeamRole = (roles: ('admin' | 'editor' | 'viewer')[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { teamId } = req.params;

      if (!teamId) {
        throw new AppError('Team ID is required', 400);
      }

      if (!req.user) {
        throw new AppError('Not authenticated', 401);
      }

      const membership = await TeamMember.findOne({
        where: { team_id: teamId, user_id: req.user.id },
      });

      if (!membership) {
        throw new AppError('Not a member of this team', 403);
      }

      if (!roles.includes(membership.role as any)) {
        throw new AppError('Insufficient permissions', 403);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
