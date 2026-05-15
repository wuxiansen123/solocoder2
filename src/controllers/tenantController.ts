import { Response } from 'express';
import { createTenant, updateTenantQuota, getTenantById, getTenantQuota, listTenants, getTenantStats } from '../models/Tenant';
import { AuthRequest } from '../middleware/auth';
import logger from '../utils/logger';

export const createTenantHandler = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role !== 'super_admin') {
      return res.status(403).json({ code: 403, message: 'Permission denied', data: null });
    }

    const { name, contact_email, status } = req.body;

    if (!name) {
      return res.status(400).json({ code: 400, message: 'Tenant name is required', data: null });
    }

    const tenant = await createTenant({
      name,
      contact_email,
      status: status || 'active'
    });

    logger.info('Tenant created', { tenantId: tenant.id });
    res.json({ code: 0, message: 'success', data: tenant });
  } catch (error) {
    logger.error('Failed to create tenant', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const updateTenantQuotaHandler = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role !== 'super_admin') {
      return res.status(403).json({ code: 403, message: 'Permission denied', data: null });
    }

    const tenantId = parseInt(req.params.id);
    if (isNaN(tenantId)) {
      return res.status(400).json({ code: 400, message: 'Invalid tenant ID', data: null });
    }

    const { max_tasks, max_parallel_executions, max_monthly_executions } = req.body;

    const quota = await updateTenantQuota(tenantId, {
      max_tasks,
      max_parallel_executions,
      max_monthly_executions
    });

    if (!quota) {
      return res.status(404).json({ code: 404, message: 'Tenant not found', data: null });
    }

    logger.info('Tenant quota updated', { tenantId });
    res.json({ code: 0, message: 'success', data: quota });
  } catch (error) {
    logger.error('Failed to update tenant quota', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getTenantStatsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.role === 'super_admin'
      ? parseInt(req.params.id)
      : req.user?.tenant_id;

    if (!tenantId || isNaN(tenantId)) {
      return res.status(400).json({ code: 400, message: 'Invalid tenant ID', data: null });
    }

    const stats = await getTenantStats(tenantId);
    const quota = await getTenantQuota(tenantId);

    res.json({
      code: 0,
      message: 'success',
      data: {
        stats,
        quota
      }
    });
  } catch (error) {
    logger.error('Failed to get tenant stats', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listTenantsHandler = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role !== 'super_admin') {
      return res.status(403).json({ code: 403, message: 'Permission denied', data: null });
    }

    const tenants = await listTenants();
    res.json({ code: 0, message: 'success', data: tenants });
  } catch (error) {
    logger.error('Failed to list tenants', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getTenantHandler = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role !== 'super_admin') {
      return res.status(403).json({ code: 403, message: 'Permission denied', data: null });
    }

    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid tenant ID', data: null });
    }

    const tenant = await getTenantById(id);
    if (!tenant) {
      return res.status(404).json({ code: 404, message: 'Tenant not found', data: null });
    }

    const quota = await getTenantQuota(id);

    res.json({ code: 0, message: 'success', data: { tenant, quota } });
  } catch (error) {
    logger.error('Failed to get tenant', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
