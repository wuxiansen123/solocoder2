import { Response, NextFunction } from 'express';
import { db } from '../config';
import { AuthRequest } from './auth';
import logger from '../utils/logger';

export const checkTaskQuota = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const tenantId = req.tenant_id || 1;

  try {
    const result = await db.query(
      `SELECT current_tasks, max_tasks FROM tenant_quotas WHERE tenant_id = $1`,
      [tenantId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ code: 403, message: 'Tenant quota not found', data: null });
    }

    const { current_tasks, max_tasks } = result.rows[0];

    if (current_tasks >= max_tasks) {
      return res.status(403).json({
        code: 403,
        message: `Task quota exceeded. Current: ${current_tasks}, Max: ${max_tasks}`,
        data: null
      });
    }

    next();
  } catch (error) {
    logger.error('Failed to check task quota', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const checkExecutionQuota = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const tenantId = req.tenant_id || 1;

  try {
    const result = await db.query(
      `SELECT monthly_executions, max_monthly_executions,
              current_parallel_executions, max_parallel_executions
       FROM tenant_quotas WHERE tenant_id = $1`,
      [tenantId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ code: 403, message: 'Tenant quota not found', data: null });
    }

    const { monthly_executions, max_monthly_executions, current_parallel_executions, max_parallel_executions } = result.rows[0];

    if (monthly_executions >= max_monthly_executions) {
      return res.status(403).json({
        code: 403,
        message: `Monthly execution quota exceeded. Current: ${monthly_executions}, Max: ${max_monthly_executions}`,
        data: null
      });
    }

    if (current_parallel_executions >= max_parallel_executions) {
      return res.status(403).json({
        code: 403,
        message: `Parallel execution quota exceeded. Current: ${current_parallel_executions}, Max: ${max_parallel_executions}`,
        data: null
      });
    }

    next();
  } catch (error) {
    logger.error('Failed to check execution quota', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
