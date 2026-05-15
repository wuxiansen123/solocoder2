import { Response } from 'express';
import { createTask, updateTask, deleteTask, getTaskById, listTasks, validateCronExpression } from '../models/Task';
import TimeWheelScheduler from '../services/TimeWheelScheduler';
import logger from '../utils/logger';
import { AuthRequest } from '../middleware/auth';

export const createTaskHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { name, type, cron_expression, interval_seconds, delay_seconds, handler_key, params, timeout_seconds, retry_count, retry_interval_seconds, status, tags, missed_schedule_strategy } = req.body;
    const tenantId = req.tenant_id || 1;

    if (!name || !type || !handler_key) {
      return res.status(400).json({ code: 400, message: 'name, type and handler_key are required', data: null });
    }

    if (!['cron', 'interval', 'delay'].includes(type)) {
      return res.status(400).json({ code: 400, message: 'Invalid task type', data: null });
    }

    if (type === 'cron' && (!cron_expression || !validateCronExpression(cron_expression))) {
      return res.status(400).json({ code: 400, message: 'Invalid cron expression', data: null });
    }

    if (type === 'interval' && (!interval_seconds || interval_seconds <= 0)) {
      return res.status(400).json({ code: 400, message: 'Invalid interval seconds', data: null });
    }

    if (type === 'delay' && (!delay_seconds || delay_seconds <= 0)) {
      return res.status(400).json({ code: 400, message: 'Invalid delay seconds', data: null });
    }

    const task = await createTask({
      tenant_id: tenantId,
      name,
      type,
      cron_expression,
      interval_seconds,
      delay_seconds,
      handler_key,
      params: params || {},
      timeout_seconds: timeout_seconds || 300,
      retry_count: retry_count || 3,
      retry_interval_seconds: retry_interval_seconds || 10,
      status: status || 'paused',
      tags: tags || [],
      missed_schedule_strategy,
    });

    if (task.status === 'active') {
      await TimeWheelScheduler.registerTask(task);
    }

    logger.info('Task created', { taskId: task.id, tenantId });
    res.json({ code: 0, message: 'success', data: task });
  } catch (error) {
    logger.error('Failed to create task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const updateTaskHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const existing = await getTaskById(tenantId, id);
    if (!existing) {
      return res.status(404).json({ code: 404, message: 'Task not found', data: null });
    }

    const { cron_expression, type } = req.body;
    if (cron_expression && !validateCronExpression(cron_expression)) {
      return res.status(400).json({ code: 400, message: 'Invalid cron expression', data: null });
    }

    const task = await updateTask(tenantId, id, req.body);
    
    if (task.status === 'active') {
      await TimeWheelScheduler.registerTask(task);
    } else {
      await TimeWheelScheduler.unregisterTask(id);
    }
    
    logger.info('Task updated', { taskId: id, tenantId });
    res.json({ code: 0, message: 'success', data: task });
  } catch (error) {
    logger.error('Failed to update task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const deleteTaskHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const success = await deleteTask(tenantId, id);
    if (!success) {
      return res.status(404).json({ code: 404, message: 'Task not found', data: null });
    }

    await TimeWheelScheduler.unregisterTask(id);

    logger.info('Task deleted', { taskId: id, tenantId });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to delete task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getTaskHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const task = await getTaskById(tenantId, id);
    if (!task) {
      return res.status(404).json({ code: 404, message: 'Task not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: task });
  } catch (error) {
    logger.error('Failed to get task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listTasksHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { name, type, status, tags, cursor, limit } = req.query;

    const result = await listTasks({
      tenant_id: tenantId,
      name: name as string,
      type: type as string,
      status: status as string,
      tags: tags ? JSON.parse(tags as string) : undefined,
      cursor: cursor ? parseInt(cursor as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });

    res.json({ code: 0, message: 'success', data: result });
  } catch (error) {
    logger.error('Failed to list tasks', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
