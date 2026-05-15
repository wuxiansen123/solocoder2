import { Response } from 'express';
import {
  createAlertRule,
  updateAlertRule,
  deleteAlertRule,
  getAlertRuleById,
  listAlertRules,
  listAlertHistory,
  acknowledgeAlert,
  getDashboardStats,
} from '../models/Alert';
import { AuthRequest } from '../middleware/auth';
import logger from '../utils/logger';

export const createAlertRuleHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { name, type, threshold, evaluation_period_seconds, notification_channel, notification_address, status } = req.body;

    if (!name || !type || threshold === undefined || !notification_channel || !notification_address) {
      return res.status(400).json({ code: 400, message: 'Missing required fields', data: null });
    }

    const rule = await createAlertRule({
      tenant_id: tenantId,
      name,
      type,
      threshold,
      evaluation_period_seconds: evaluation_period_seconds || 300,
      notification_channel,
      notification_address,
      status: status || 'enabled'
    });

    logger.info('Alert rule created', { ruleId: rule.id, tenantId });
    res.json({ code: 0, message: 'success', data: rule });
  } catch (error) {
    logger.error('Failed to create alert rule', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const updateAlertRuleHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const ruleId = parseInt(req.params.id);

    if (isNaN(ruleId)) {
      return res.status(400).json({ code: 400, message: 'Invalid rule ID', data: null });
    }

    const rule = await updateAlertRule(tenantId, ruleId, req.body);

    if (!rule) {
      return res.status(404).json({ code: 404, message: 'Alert rule not found', data: null });
    }

    logger.info('Alert rule updated', { ruleId, tenantId });
    res.json({ code: 0, message: 'success', data: rule });
  } catch (error) {
    logger.error('Failed to update alert rule', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const deleteAlertRuleHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const ruleId = parseInt(req.params.id);

    if (isNaN(ruleId)) {
      return res.status(400).json({ code: 400, message: 'Invalid rule ID', data: null });
    }

    const deleted = await deleteAlertRule(tenantId, ruleId);

    if (!deleted) {
      return res.status(404).json({ code: 404, message: 'Alert rule not found', data: null });
    }

    logger.info('Alert rule deleted', { ruleId, tenantId });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to delete alert rule', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getAlertRuleHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const ruleId = parseInt(req.params.id);

    if (isNaN(ruleId)) {
      return res.status(400).json({ code: 400, message: 'Invalid rule ID', data: null });
    }

    const rule = await getAlertRuleById(tenantId, ruleId);

    if (!rule) {
      return res.status(404).json({ code: 404, message: 'Alert rule not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: rule });
  } catch (error) {
    logger.error('Failed to get alert rule', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listAlertRulesHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const rules = await listAlertRules(tenantId);
    res.json({ code: 0, message: 'success', data: rules });
  } catch (error) {
    logger.error('Failed to list alert rules', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listAlertHistoryHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { rule_id, acknowledged, page = 1, page_size = 20 } = req.query;

    const history = await listAlertHistory(
      tenantId,
      rule_id ? parseInt(rule_id as string) : undefined,
      acknowledged === 'true',
      parseInt(page as string),
      parseInt(page_size as string)
    );

    res.json({ code: 0, message: 'success', data: history });
  } catch (error) {
    logger.error('Failed to list alert history', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const acknowledgeAlertHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const historyId = parseInt(req.params.id);

    if (isNaN(historyId)) {
      return res.status(400).json({ code: 400, message: 'Invalid history ID', data: null });
    }

    const history = await acknowledgeAlert(historyId, req.user?.id || 0);

    if (!history) {
      return res.status(404).json({ code: 404, message: 'Alert history not found', data: null });
    }

    logger.info('Alert acknowledged', { historyId, tenantId, userId: req.user?.id });
    res.json({ code: 0, message: 'success', data: history });
  } catch (error) {
    logger.error('Failed to acknowledge alert', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getDashboardStatsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const stats = await getDashboardStats(tenantId);
    res.json({ code: 0, message: 'success', data: stats });
  } catch (error) {
    logger.error('Failed to get dashboard stats', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
