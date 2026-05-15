import { Request, Response } from 'express';
import { db } from '../config';
import logger from '../utils/logger';

export const getTaskLogs = async (req: Request, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);
    if (isNaN(taskId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const traceId = req.query.trace_id as string;

    let query = `
      SELECT tl.*, ti.task_id
      FROM task_logs tl
      JOIN task_instances ti ON tl.instance_id = ti.id
      WHERE ti.task_id = $1
    `;
    const params: any[] = [taskId];

    if (traceId) {
      query += ` AND tl.trace_id = $2`;
      params.push(traceId);
    }

    query += ` ORDER BY tl.created_at ASC`;

    const result = await db.query(query, params);

    res.json({ code: 0, message: 'success', data: result.rows });
  } catch (error) {
    logger.error('Failed to get task logs', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listLogs = async (req: Request, res: Response) => {
  try {
    const { task_id, status, start_time, end_time, page, page_size } = req.query;
    const pageNum = parseInt(page as string) || 1;
    const pageSize = parseInt(page_size as string) || 20;
    const offset = (pageNum - 1) * pageSize;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (task_id) {
      conditions.push(`ti.task_id = $${paramIndex}`);
      params.push(parseInt(task_id as string));
      paramIndex++;
    }

    if (status) {
      conditions.push(`tl.event_type = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }

    if (start_time) {
      conditions.push(`tl.created_at >= $${paramIndex}`);
      params.push(new Date(start_time as string));
      paramIndex++;
    }

    if (end_time) {
      conditions.push(`tl.created_at <= $${paramIndex}`);
      params.push(new Date(end_time as string));
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await db.query(
      `SELECT tl.*, ti.task_id
       FROM task_logs tl
       JOIN task_instances ti ON tl.instance_id = ti.id
       ${whereClause}
       ORDER BY tl.created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, pageSize, offset]
    );

    const countResult = await db.query(
      `SELECT COUNT(*)
       FROM task_logs tl
       JOIN task_instances ti ON tl.instance_id = ti.id
       ${whereClause}`,
      params
    );

    res.json({
      code: 0,
      message: 'success',
      data: {
        items: result.rows,
        total: parseInt(countResult.rows[0].count),
        page: pageNum,
        page_size: pageSize
      }
    });
  } catch (error) {
    logger.error('Failed to list logs', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const reportExecutionLog = async (req: Request, res: Response) => {
  try {
    const { instance_id, trace_id, content, status } = req.body;

    await db.query(
      `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [instance_id, trace_id, status, content]
    );

    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to report execution log', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
