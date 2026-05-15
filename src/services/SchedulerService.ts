import { db, redis } from '../config';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import cronParser from 'cron-parser';

const ADVISORY_LOCK_KEY = 123456;

class SchedulerService {
  private isRunning: boolean = false;
  private intervalId: NodeJS.Timeout | null = null;

  async start() {
    if (this.isRunning) return;
    
    this.isRunning = true;
    logger.info('Scheduler service starting...');
    
    try {
      await this.releaseLock();
    } catch (error) {
      logger.warn('Failed to release previous lock', error);
    }
    
    this.tick();
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  async stop() {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    await this.releaseLock();
    logger.info('Scheduler service stopped');
  }

  private async acquireLock(): Promise<boolean> {
    const result = await db.query('SELECT pg_try_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
    return result.rows[0].pg_try_advisory_lock;
  }

  private async releaseLock() {
    await db.query('SELECT pg_advisory_unlock_all()');
  }

  private async tick() {
    if (!this.isRunning) return;

    try {
      const hasLock = await this.acquireLock();
      if (!hasLock) {
        return;
      }

      const now = new Date();
      const result = await db.query(
        `SELECT * FROM tasks 
         WHERE status = 'active' 
           AND next_run_at <= $1
         ORDER BY next_run_at ASC
         FOR UPDATE SKIP LOCKED`,
        [now]
      );

      const tasks = result.rows;

      for (const task of tasks) {
        await this.processTask(task);
      }

    } catch (error) {
      logger.error('Scheduler tick failed', error);
    }
  }

  private async processTask(task: any) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const traceId = uuidv4();
      
      const instanceResult = await client.query(
        `INSERT INTO task_instances 
         (task_id, scheduled_at, status, trace_id, retry_count, max_retry_count, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         RETURNING id`,
        [task.id, new Date(), 'pending', traceId, 0, task.retry_count]
      );
      
      const instanceId = instanceResult.rows[0].id;

      await client.query(
        `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [instanceId, traceId, 'scheduled', `Task scheduled: ${task.name}`]
      );

      const nextRunAt = this.calculateNextRun(task);
      
      if (task.type === 'delay') {
        await client.query(
          `UPDATE tasks SET status = 'paused', next_run_at = NULL, updated_at = NOW() WHERE id = $1`,
          [task.id]
        );
      } else {
        await client.query(
          `UPDATE tasks SET next_run_at = $1, updated_at = NOW() WHERE id = $2`,
          [nextRunAt, task.id]
        );
      }

      await client.query('COMMIT');

      await redis.lpush('task:pending', instanceId.toString());

      logger.info('Task scheduled', { taskId: task.id, instanceId, traceId });
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Failed to process task', { taskId: task.id, error });
    } finally {
      client.release();
    }
  }

  private calculateNextRun(task: any): Date | null {
    if (task.type === 'cron' && task.cron_expression) {
      try {
        const interval = cronParser.parseExpression(task.cron_expression);
        return interval.next().toDate();
      } catch {
        return null;
      }
    } else if (task.type === 'interval' && task.interval_seconds) {
      return new Date(Date.now() + task.interval_seconds * 1000);
    }
    return null;
  }
}

export default new SchedulerService();
