import { Request, Response } from 'express';
import { db, redis } from '../config';
import logger from '../utils/logger';

export const listDeadLetterTasks = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.page_size as string) || 20;
    const offset = (page - 1) * pageSize;

    const result = await db.query(
      `SELECT * FROM dead_letter_tasks 
       WHERE processed = false
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [pageSize, offset]
    );

    const countResult = await db.query(
      `SELECT COUNT(*) FROM dead_letter_tasks WHERE processed = false`
    );

    res.json({
      code: 0,
      message: 'success',
      data: {
        items: result.rows,
        total: parseInt(countResult.rows[0].count),
        page,
        page_size: pageSize
      }
    });
  } catch (error) {
    logger.error('Failed to list dead letter tasks', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const retryDeadLetterTask = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid dead letter ID', data: null });
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const deadLetterResult = await client.query(
        `SELECT * FROM dead_letter_tasks WHERE id = $1 FOR UPDATE`,
        [id]
      );

      if (deadLetterResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ code: 404, message: 'Dead letter task not found', data: null });
      }

      const deadLetter = deadLetterResult.rows[0];

      const instanceResult = await client.query(
        `INSERT INTO task_instances 
         (task_id, scheduled_at, status, trace_id, retry_count, max_retry_count, created_at)
         SELECT task_id, NOW(), 'pending', trace_id, 0, max_retry_count, NOW()
         FROM task_instances
         WHERE id = $1
         RETURNING id`,
        [deadLetter.task_instance_id]
      );

      const newInstanceId = instanceResult.rows[0].id;

      await client.query(
        `UPDATE dead_letter_tasks SET processed = true WHERE id = $1`,
        [id]
      );

      await client.query('COMMIT');

      await redis.lpush('task:pending', newInstanceId.toString());

      logger.info('Dead letter task retried', { deadLetterId: id, newInstanceId });
      res.json({ code: 0, message: 'success', data: { new_instance_id: newInstanceId } });
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Failed to retry dead letter task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const deleteDeadLetterTask = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid dead letter ID', data: null });
    }

    const result = await db.query(
      `UPDATE dead_letter_tasks SET processed = true WHERE id = $1`,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ code: 404, message: 'Dead letter task not found', data: null });
    }

    logger.info('Dead letter task deleted', { deadLetterId: id });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to delete dead letter task', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
