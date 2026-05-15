import { db, redis } from '../config';
import logger from '../utils/logger';

class RetryService {
  private isRunning: boolean = false;
  private intervalId: NodeJS.Timeout | null = null;

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info('Retry service starting...');
    this.checkTimeouts();
    this.intervalId = setInterval(() => this.checkTimeouts(), 10000);
  }

  stop() {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private async checkTimeouts() {
    try {
      const result = await db.query(
        `SELECT ti.*, t.name as task_name
         FROM task_instances ti
         JOIN tasks t ON ti.task_id = t.id
         WHERE ti.status = 'running'
           AND ti.started_at < NOW() - INTERVAL '5 minutes'`
      );

      for (const instance of result.rows) {
        const key = `task:running:${instance.id}`;
        const exists = await redis.exists(key);
        
        if (!exists) {
          await this.handleTimeout(instance);
        }
      }
    } catch (error) {
      logger.error('Failed to check timeouts', error);
    }
  }

  private async handleTimeout(instance: any) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `UPDATE task_instances SET status = 'failed' WHERE id = $1`,
        [instance.id]
      );

      await client.query(
        `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [instance.id, instance.trace_id, 'failed', 'Task execution timeout']
      );

      if (instance.retry_count < instance.max_retry_count) {
        await this.retryTask(instance, client);
      } else {
        await this.moveToDeadLetter(instance, client);
      }

      await client.query('COMMIT');
      logger.info('Task timeout handled', { instanceId: instance.id });
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Failed to handle timeout', { instanceId: instance.id, error });
    } finally {
      client.release();
    }
  }

  private async retryTask(instance: any, client: any) {
    const retryDelays = [10, 30, 60];
    const delay = retryDelays[instance.retry_count] || 60;
    const nextRunAt = new Date(Date.now() + delay * 1000);

    await client.query(
      `INSERT INTO task_instances 
       (task_id, scheduled_at, status, trace_id, retry_count, max_retry_count, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id`,
      [instance.task_id, nextRunAt, 'pending', instance.trace_id, instance.retry_count + 1, instance.max_retry_count]
    );

    await client.query(
      `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [instance.id, instance.trace_id, 'retried', `Task retried, next run at ${nextRunAt.toISOString()}`]
    );

    await redis.lpush('task:pending', instance.id.toString());
  }

  private async moveToDeadLetter(instance: any, client: any) {
    await client.query(
      `INSERT INTO dead_letter_tasks 
       (task_instance_id, task_name, params, failure_reason, failed_at, retry_count, processed, created_at)
       VALUES ($1, $2, $3, $4, NOW(), $5, false, NOW())`,
      [instance.id, instance.task_name, instance.params, 'Max retries exceeded', instance.retry_count]
    );

    await client.query(
      `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [instance.id, instance.trace_id, 'dead_letter', 'Task moved to dead letter queue']
    );
  }

  async reportTaskResult(instanceId: number, status: 'success' | 'failed', output?: string, error?: string) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const instanceResult = await client.query(
        `SELECT ti.*, t.name as task_name
         FROM task_instances ti
         JOIN tasks t ON ti.task_id = t.id
         WHERE ti.id = $1
         FOR UPDATE`,
        [instanceId]
      );

      if (instanceResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return;
      }

      const instance = instanceResult.rows[0];

      await client.query(
        `UPDATE task_instances 
         SET status = $1, completed_at = NOW()
         WHERE id = $2`,
        [status, instanceId]
      );

      await client.query(
        `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [instanceId, instance.trace_id, status, output || error || '']
      );

      await redis.del(`task:running:${instanceId}`);

      if (status === 'failed' && instance.retry_count < instance.max_retry_count) {
        await this.retryTask(instance, client);
      } else if (status === 'failed') {
        await this.moveToDeadLetter(instance, client);
      }

      await client.query('COMMIT');
      logger.info('Task result reported', { instanceId, status });
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Failed to report task result', { instanceId, error });
    } finally {
      client.release();
    }
  }
}

export default new RetryService();
