import { db, redis } from '../config';
import { getAvailableWorkers } from '../models/Worker';
import logger from '../utils/logger';
import axios from 'axios';

class DispatcherService {
  private isRunning: boolean = false;

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info('Dispatcher service starting...');
    this.processQueue();
  }

  stop() {
    this.isRunning = false;
  }

  private async processQueue() {
    while (this.isRunning) {
      try {
        const result = await redis.brpop('task:pending', 5);
        if (!result) continue;

        const instanceId = parseInt(result[1]);
        await this.dispatchTask(instanceId);
      } catch (error) {
        logger.error('Failed to process queue', error);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  private async dispatchTask(instanceId: number) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const instanceResult = await client.query(
        `SELECT ti.*, t.handler_key, t.params, t.timeout_seconds, t.name as task_name
         FROM task_instances ti
         JOIN tasks t ON ti.task_id = t.id
         WHERE ti.id = $1 AND ti.status = 'pending'
         FOR UPDATE SKIP LOCKED`,
        [instanceId]
      );

      if (instanceResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return;
      }

      const instance = instanceResult.rows[0];
      const workers = await getAvailableWorkers();

      if (workers.length === 0) {
        await redis.lpush('task:pending', instanceId.toString());
        await client.query('ROLLBACK');
        return;
      }

      const worker = workers[0];

      try {
        await axios.post(`http://${worker.ip_address}:${worker.port}/api/worker/execute`, {
          instance_id: instanceId,
          handler_key: instance.handler_key,
          params: instance.params,
          trace_id: instance.trace_id,
        }, {
          timeout: 5000
        });

        await client.query(
          `UPDATE task_instances 
           SET status = 'running', worker_id = $1, started_at = NOW()
           WHERE id = $2`,
          [worker.id, instanceId]
        );

        await client.query(
          `INSERT INTO task_logs (instance_id, trace_id, event_type, content, created_at)
           VALUES ($1, $2, $3, $4, NOW())`,
          [instanceId, instance.trace_id, 'dispatched', `Task dispatched to worker ${worker.id}`]
        );

        await redis.setex(
          `task:running:${instanceId}`,
          instance.timeout_seconds + 5,
          JSON.stringify({ worker_id: worker.id, trace_id: instance.trace_id })
        );

        await client.query('COMMIT');
        logger.info('Task dispatched', { instanceId, workerId: worker.id });
      } catch (error) {
        await client.query('ROLLBACK');
        await redis.lpush('task:pending', instanceId.toString());
        logger.warn('Failed to dispatch task, requeued', { instanceId, error });
      }
    } finally {
      client.release();
    }
  }
}

export default new DispatcherService();
