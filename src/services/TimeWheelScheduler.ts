import { Redis } from 'ioredis';
import { db } from '../config/redis';
import { pool } from '../config/database';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import cronParser from 'cron-parser';

const SHARD_COUNT = 10;
const BATCH_SIZE = 500;
const PENDING_BATCH_SIZE = 50;
const LEADER_TTL = 5000;
const LEADER_RENEW_INTERVAL = 3000;

export interface ScheduledTask {
  id: number;
  tenant_id: number;
  name: string;
  type: string;
  cron_expression?: string;
  interval_seconds?: number;
  handler_key: string;
  params: any;
  timeout_seconds: number;
  retry_count: number;
  next_run_at: Date;
}

class TimeWheelScheduler {
  private isRunning: boolean = false;
  private shardLeaders: Map<number, string> = new Map();
  private hostname: string;
  private timer: NodeJS.Timeout | null = null;
  private pendingTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.hostname = process.env.HOSTNAME || `scheduler_${process.pid}`;
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info('TimeWheelScheduler starting...', { shards: SHARD_COUNT, hostname: this.hostname });

    await this.recoverRunningInstances();
    await this.initializeAllTasks();

    this.timer = setInterval(() => this.tick(), 1000);
    this.pendingTimer = setInterval(() => this.processPendingQueue(), 10);

    setInterval(() => this.renewLeadership(), LEADER_RENEW_INTERVAL);

    logger.info('TimeWheelScheduler started');
  }

  stop() {
    this.isRunning = false;
    if (this.timer) clearInterval(this.timer);
    if (this.pendingTimer) clearInterval(this.pendingTimer);
    logger.info('TimeWheelScheduler stopped');
  }

  private async acquireLeader(shardId: number): Promise<boolean> {
    const key = `scheduler:leader:${shardId}`;
    const result = await db.set(key, this.hostname, 'PX', LEADER_TTL, 'NX');
    return result === 'OK';
  }

  private async renewLeadership() {
    for (const shardId of this.shardLeaders.keys()) {
      const key = `scheduler:leader:${shardId}`;
      const currentLeader = await db.get(key);
      
      if (currentLeader === this.hostname) {
        await db.pexpire(key, LEADER_TTL);
      } else {
        this.shardLeaders.delete(shardId);
      }
    }
  }

  private async tick() {
    if (!this.isRunning) return;

    const now = Date.now();

    for (let shardId = 0; shardId < SHARD_COUNT; shardId++) {
      try {
        if (!this.shardLeaders.has(shardId)) {
          const acquired = await this.acquireLeader(shardId);
          if (acquired) {
            this.shardLeaders.set(shardId, this.hostname);
            logger.debug('Acquired leadership for shard', { shardId });
          }
        }

        if (this.shardLeaders.has(shardId)) {
          await this.processShard(shardId, now);
        }
      } catch (error) {
        logger.error('Error processing shard', { shardId, error });
      }
    }
  }

  private async processShard(shardId: number, now: number) {
    const timelineKey = `scheduler:timeline:${shardId}`;
    const pendingKey = `scheduler:pending:${shardId}`;

    const luaScript = `
      local timeline_key = KEYS[1]
      local pending_key = KEYS[2]
      local now = tonumber(ARGV[1])
      local batch_size = tonumber(ARGV[2])

      local tasks = redis.call('ZRANGEBYSCORE', timeline_key, 0, now, 'LIMIT', 0, batch_size)

      if #tasks > 0 then
        redis.call('ZREM', timeline_key, unpack(tasks))
        redis.call('RPUSH', pending_key, unpack(tasks))
        return #tasks
      end
      return 0
    `;

    try {
      const result = await db.eval(luaScript, 2, timelineKey, pendingKey, now, BATCH_SIZE);
      
      if (result && typeof result === 'number' && result > 0) {
        logger.debug('Moved tasks to pending queue', { shardId, count: result });
      }
    } catch (error) {
      logger.error('Lua script execution failed', { shardId, error });
    }
  }

  private async processPendingQueue() {
    if (!this.isRunning) return;

    for (let shardId = 0; shardId < SHARD_COUNT; shardId++) {
      const pendingKey = `scheduler:pending:${shardId}`;
      
      try {
        const taskIds = await this.blpopMultiple(pendingKey, PENDING_BATCH_SIZE);
        
        if (taskIds.length > 0) {
          await this.createInstancesBatch(taskIds, shardId);
        }
      } catch (error) {
        logger.error('Error processing pending queue', { shardId, error });
      }
    }
  }

  private async blpopMultiple(key: string, count: number): Promise<number[]> {
    const results: number[] = [];
    
    for (let i = 0; i < count; i++) {
      const result = await db.lpop(key);
      if (result) {
        results.push(parseInt(result));
      } else {
        break;
      }
    }
    
    return results;
  }

  private async createInstancesBatch(taskIds: number[], shardId: number) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const tasksResult = await client.query(
        `SELECT * FROM tasks WHERE id = ANY($1) AND status = 'active'`,
        [taskIds]
      );

      const tasks = tasksResult.rows;
      
      if (tasks.length === 0) {
        await client.query('ROLLBACK');
        return;
      }

      const values: any[] = [];
      const placeholders: string[] = [];
      let paramIndex = 1;

      for (const task of tasks) {
        const traceId = uuidv4();
        placeholders.push(`($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`);
        values.push(task.tenant_id, task.id, new Date(), 'pending', traceId, 0, task.retry_count);
      }

      const insertResult = await client.query(
        `INSERT INTO task_instances (tenant_id, task_id, scheduled_at, status, trace_id, retry_count, max_retry_count)
         VALUES ${placeholders.join(', ')}
         RETURNING id, task_id`,
        values
      );

      for (const task of tasks) {
        const nextRunAt = this.calculateNextRun(task);
        
        if (task.type === 'delay') {
          await client.query(
            `UPDATE tasks SET status = 'paused', next_run_at = NULL, updated_at = NOW() WHERE id = $1`,
            [task.id]
          );
        } else if (nextRunAt) {
          await client.query(
            `UPDATE tasks SET next_run_at = $1, updated_at = NOW() WHERE id = $2`,
            [nextRunAt, task.id]
          );
          
          const targetShard = task.id % SHARD_COUNT;
          const timelineKey = `scheduler:timeline:${targetShard}`;
          await db.zadd(timelineKey, nextRunAt.getTime(), task.id.toString());
        }
      }

      await client.query('COMMIT');

      for (const instance of insertResult.rows) {
        await db.lpush(`task:dispatch:${instance.task_id % 1000}`, JSON.stringify({
          instance_id: instance.id,
          task_id: instance.task_id,
          created_at: Date.now()
        }));
      }

      logger.debug('Created task instances', { count: insertResult.rows.length, shardId });
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Failed to create task instances', { error });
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

  async registerTask(task: ScheduledTask): Promise<void> {
    if (!task.next_run_at) return;

    const shardId = task.id % SHARD_COUNT;
    const timelineKey = `scheduler:timeline:${shardId}`;
    
    await db.zadd(timelineKey, task.next_run_at.getTime(), task.id.toString());
    logger.debug('Task registered in time wheel', { taskId: task.id, shardId });
  }

  async unregisterTask(taskId: number): Promise<void> {
    const shardId = taskId % SHARD_COUNT;
    const timelineKey = `scheduler:timeline:${shardId}`;
    
    await db.zrem(timelineKey, taskId.toString());
    logger.debug('Task unregistered from time wheel', { taskId, shardId });
  }

  async updateTaskSchedule(task: ScheduledTask): Promise<void> {
    await this.unregisterTask(task.id);
    if (task.next_run_at) {
      await this.registerTask(task);
    }
  }

  private async recoverRunningInstances() {
    logger.info('Recovering running instances...');
    
    const client = await pool.connect();
    
    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      
      const result = await client.query(
        `UPDATE task_instances 
         SET status = 'failed', completed_at = NOW()
         WHERE status = 'running' AND started_at < $1
         RETURNING id`,
        [fiveMinutesAgo]
      );

      if (result.rows.length > 0) {
        logger.info('Recovered running instances', { count: result.rows.length });
        
        for (const row of result.rows) {
          await db.lpush('task:retry', JSON.stringify({
            instance_id: row.id,
            reason: 'timeout_recovery',
            recovered_at: new Date().toISOString()
          }));
        }
      }
    } catch (error) {
      logger.error('Failed to recover running instances', { error });
    } finally {
      client.release();
    }
  }

  async initializeAllTasks() {
    logger.info('Initializing all active tasks in time wheel...');
    
    const client = await pool.connect();
    
    try {
      for (let shardId = 0; shardId < SHARD_COUNT; shardId++) {
        await db.del(`scheduler:timeline:${shardId}`);
      }

      let offset = 0;
      const batchSize = 1000;
      let totalCount = 0;

      while (true) {
        const result = await client.query(
          `SELECT * FROM tasks 
           WHERE status = 'active' AND next_run_at IS NOT NULL
           ORDER BY id
           LIMIT $1 OFFSET $2`,
          [batchSize, offset]
        );

        if (result.rows.length === 0) break;

        const multi = db.multi();
        
        for (const task of result.rows) {
          const shardId = task.id % SHARD_COUNT;
          const timelineKey = `scheduler:timeline:${shardId}`;
          multi.zadd(timelineKey, task.next_run_at.getTime(), task.id.toString());
        }

        await multi.exec();
        
        totalCount += result.rows.length;
        offset += batchSize;
      }

      logger.info('Initialized tasks in time wheel', { count: totalCount });
    } catch (error) {
      logger.error('Failed to initialize tasks', { error });
    } finally {
      client.release();
    }
  }
}

export default new TimeWheelScheduler();
