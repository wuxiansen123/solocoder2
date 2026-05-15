import { Response, NextFunction } from 'express';
import { db } from '../config';
import { AuthRequest } from './auth';
import logger from '../utils/logger';

export const auditLog = (operationType: string, targetType: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      const targetId = req.params.id ? parseInt(req.params.id) : null;
      const params = { ...req.body, ...req.query };

      await db.query(
        `INSERT INTO audit_logs (user_id, operation_type, target_type, target_id, request_params, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [userId, operationType, targetType, targetId, JSON.stringify(params)]
      );

      logger.info('Audit log recorded', { operationType, targetType, userId });
    } catch (error) {
      logger.error('Failed to record audit log', error);
    }

    next();
  };
};
