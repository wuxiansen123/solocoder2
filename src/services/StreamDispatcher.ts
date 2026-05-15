import { Redis } from 'ioredis';
import { db } from '../config/redis';
import { pool } from '../config/database';
import logger from '../utils/logger';

const DISPATCH_BATCH_SIZE = 100;
const RESULT_BATCH_SIZE = 100;
const CONSUMER_GROUP = 'dispatcher_group';
const WORKER_HEARTBEAT_TTL = 30000;

export interface WorkerInfo {
  id: number;
  tenant_id: number;
  name: string;
  hostname: string;
  ip_address: string;
  port: number;
  max_parallel: number;
  current_running: number;
  last_heartbeat: Date;
  registered_at: Date;
}

class StreamDispatcher {
  private isRunning: boolean = false;
  private workerRegistry: Map<string, WorkerInfo> = new Map();

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info('StreamDispatcher starting...');

    await this.initConsumerGroups();
    await this.syncWorkerRegistry();

    this.startDispatchConsumers();
    this.startResultConsumers();
    this.startWorkerHealthCheck();
    this.startResultBatchWriter();

    logger.info('StreamDispatcher started');
  }

  stop() {
    this.isRunning = false;
    logger.info('StreamDispatcher stopped');
  }

  private async initConsumerGroups() {
    for (let i = 0; i < 1000; i++) {
      const dispatchStream = `task:dispatch:${i}`;
      const resultStream = `task:result:${i}`;
      
      try {
        await db.xgroup('CREATE', dispatchStream, CONSUMER_GROUP, '$', 'MKSTREAM');
      } catch (error) {
      }
      
      try {
        await db.xgroup('CREATE', resultStream, CONSUMER_GROUP, '$', 'MKSTREAM');
      } catch (error) {
      }
    }
  }

  private async syncWorkerRegistry() {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        `SELECT * FROM workers WHERE status = 'online'`
      );

      for (const worker of result.rows) {
        const key = `worker:registry:${worker.tenant_id}:${worker.id}`;
        await db.hset(key, {
          id: worker.id.toString(),
          tenant_id: worker.tenant_id.toString(),
          name: worker.name,
          hostname: worker.hostname,
          ip_address: worker.ip_address,
          port: worker.port.toString(),
          max_parallel: worker.max_parallel.toString(),
          current_running: worker.current_running.toString(),
          last_heartbeat: worker.last_heartbeat.toISOString(),
          registered_at: worker.registered_at.toISOString()
        });
        await db.pexpire(key, WORKER_HEARTBEAT_TTL);
        
        this.workerRegistry.set(`${worker.tenant_id}:${worker.id}`, worker);
      }

      logger.info('Worker registry synced', { count: result.rows.length });
    } catch (error) {
      logger.error('Failed to sync worker registry', { error });
    } finally {
      client.release();
    }
  }

  private startDispatchConsumers() {
    for (let i = 0; i < 100; i++) {
      this.consumeDispatchStream(i);
    }
  }

  private async consumeDispatchStream(shardIndex: number) {
    const consumerName = `consumer_${process.pid}_${shardIndex}`;
    
    while (this.isRunning) {
      try {
        for (let i = shardIndex; i < 1000; i += 100) {
          const streamKey = `task:dispatch:${i}`;
          
          const result = await db.xreadgroup(
            'GROUP', CONSUMER_GROUP, consumerName,
            'COUNT', DISPATCH_BATCH_SIZE,
            'BLOCK', 100,
            'STREAMS', streamKey, '>'
          );

          if (result && result.length > 0) {
            const messages = result[0][1];
            await this.processDispatchMessages(messages, streamKey);
          }
        }
      } catch (error) {
        logger.error('Error consuming dispatch stream', { shardIndex, error });
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  private async processDispatchMessages(messages: any[], streamKey: string) {
    for (const [messageId, fields] of messages) {
      try {
        const data: any = {};
        for (let i = 0; i < fields.length; i += 2) {
          data[fields[i]] = fields[i + 1];
        }

        const instanceId = parseInt(data.instance_id);
        const taskId = parseInt(data.task_id);

        const instanceResult = await pool.query(
          `SELECT ti.*, t.tenant_id, t.handler_key, t.params, t.name as task_name
           FROM task_instances ti
           JOIN tasks t ON ti.task_id = t.id
           WHERE ti.id = $1`,
          [instanceId]
        );

        if (instanceResult.rows.length === 0) {
          await db.xack(streamKey, CONSUMER_GROUP, messageId);
          continue;
        }

        const instance = instanceResult.rows[0];
        const worker = await this.getAvailableWorker(instance.tenant_id);

        if (worker) {
          const dispatchStream = `worker:${worker.id}:tasks`;
          
          await db.xadd(dispatchStream, '*',
            'instance_id', instanceId.toString(),
            'task_id', taskId.toString(),
            'tenant_id', instance.tenant_id.toString(),
            'handler_key', instance.handler_key,
            'params', JSON.stringify(instance.params),
            'trace_id', instance.trace_id,
            'dispatched_at', Date.now().toString()
          );

          await db.hincrby(`worker:registry:${instance.tenant_id}:${worker.id}`, 'current_running', 1);

          await pool.query(
            `UPDATE task_instances 
             SET status = 'dispatched', worker_id = $1, started_at = NOW()
             WHERE id = $2`,
            [worker.id, instanceId]
          );

          logger.debug('Task dispatched to worker', { instanceId, workerId: worker.id });
        }

        await db.xack(streamKey, CONSUMER_GROUP, messageId);
      } catch (error) {
        logger.error('Error processing dispatch message', { messageId, error });
      }
    }
  }

  private async getAvailableWorker(tenantId: number): Promise<WorkerInfo | null> {
    const keys = await db.keys(`worker:registry:${tenantId}:*`);
    
    if (keys.length === 0) return null;

    const workers: WorkerInfo[] = [];
    
    for (const key of keys) {
      const data = await db.hgetall(key);
      if (data && data.id) {
        workers.push({
          id: parseInt(data.id),
          tenant_id: parseInt(data.tenant_id),
          name: data.name,
          hostname: data.hostname,
          ip_address: data.ip_address,
          port: parseInt(data.port),
          max_parallel: parseInt(data.max_parallel),
          current_running: parseInt(data.current_running) || 0,
          last_heartbeat: new Date(data.last_heartbeat),
          registered_at: new Date(data.registered_at)
        });
      }
    }

    const available = workers.filter(w => w.current_running < w.max_parallel);
    
    if (available.length === 0) return null;

    available.sort((a, b) => a.current_running - b.current_running);
    
    return available[0];
  }

  private startResultConsumers() {
    for (let i = 0; i < 50; i++) {
      this.consumeResultStream(i);
    }
  }

  private async consumeResultStream(shardIndex: number) {
    const consumerName = `result_consumer_${process.pid}_${shardIndex}`;
    
    while (this.isRunning) {
      try {
        for (let i = shardIndex; i < 1000; i += 50) {
          const streamKey = `task:result:${i}`;
          
          const result = await db.xreadgroup(
            'GROUP', CONSUMER_GROUP, consumerName,
            'COUNT', RESULT_BATCH_SIZE,
            'BLOCK', 100,
            'STREAMS', streamKey, '>'
          );

          if (result && result.length > 0) {
            const messages = result[0][1];
            await this.processResultMessages(messages, streamKey);
          }
        }
      } catch (error) {
        logger.error('Error consuming result stream', { shardIndex, error });
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  private async processResultMessages(messages: any[], streamKey: string) {
    for (const [messageId, fields] of messages) {
      try {
        const data: any = {};
        for (let i = 0; i < fields.length; i += 2) {
          data[fields[i]] = fields[i + 1];
        }

        const instanceId = parseInt(data.instance_id);
        const success = data.success === 'true';
        const output = data.output ? JSON.parse(data.output) : null;
        const error = data.error || null;
        const durationMs = parseInt(data.duration_ms) || 0;

        const tempKey = `task_result:${instanceId}`;
        await db.setex(tempKey, 300, JSON.stringify({
          instance_id: instanceId,
          success,
          output,
          error,
          duration_ms: durationMs,
          received_at: Date.now()
        }));

        await db.xack(streamKey, CONSUMER_GROUP, messageId);
      } catch (error) {
        logger.error('Error processing result message', { messageId, error });
      }
    }
  }

  private startResultBatchWriter() {
    setInterval(async () => {
      if (!this.isRunning) return;

      try {
        let cursor = '0';
        const allKeys: string[] = [];
        
        do {
          const result = await db.scan(cursor, 'MATCH', 'task_result:*', 'COUNT', 100);
          cursor = result[0];
          allKeys.push(...result[1]);
        } while (cursor !== '0');
        
        if (allKeys.length > 0) {
          const values = await db.mget(...allKeys);
          
          const updates: any[] = [];
          
          for (let i = 0; i < allKeys.length; i++) {
            if (values[i]) {
              const data = JSON.parse(values[i]);
              updates.push(data);
            }
          }

          if (updates.length > 0) {
            await this.batchUpdateResults(updates);
            await db.del(...allKeys);
            logger.debug('Batch updated task results', { count: updates.length });
          }
        }
      } catch (error) {
        logger.error('Error in batch result writer', { error });
      }
    }, 500);
  }

  private async batchUpdateResults(updates: any[]) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      for (const update of updates) {
        const status = update.success ? 'success' : 'failed';
        
        await client.query(
          `UPDATE task_instances 
           SET status = $1, completed_at = NOW()
           WHERE id = $2`,
          [status, update.instance_id]
        );

        if (!update.success) {
          await client.query(
            `INSERT INTO dead_letter_tasks 
             (tenant_id, task_instance_id, task_name, failure_reason, created_at)
             SELECT t.tenant_id, $1, t.name, $2, NOW()
             FROM task_instances ti
             JOIN tasks t ON ti.task_id = t.id
             WHERE ti.id = $1`,
            [update.instance_id, update.error]
          );
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private startWorkerHealthCheck() {
    setInterval(async () => {
      if (!this.isRunning) return;

      try {
        const offlineThreshold = new Date(Date.now() - WORKER_HEARTBEAT_TTL);
        
        const client = await pool.connect();
        
        try {
          const result = await client.query(
            `UPDATE workers 
             SET status = 'offline'
             WHERE last_heartbeat < $1 AND status = 'online'
             RETURNING id, tenant_id`,
            [offlineThreshold]
          );

          for (const worker of result.rows) {
            const key = `worker:registry:${worker.tenant_id}:${worker.id}`;
            await db.del(key);
            this.workerRegistry.delete(`${worker.tenant_id}:${worker.id}`);
          }

          if (result.rows.length > 0) {
            logger.info('Marked workers as offline', { count: result.rows.length });
          }
        } finally {
          client.release();
        }
      } catch (error) {
        logger.error('Error in worker health check', { error });
      }
    }, 10000);
  }

  async registerWorkerHeartbeat(workerId: number, tenantId: number, currentRunning: number) {
    const key = `worker:registry:${tenantId}:${workerId}`;
    
    await db.hset(key, {
      current_running: currentRunning.toString(),
      last_heartbeat: new Date().toISOString()
    });
    await db.pexpire(key, WORKER_HEARTBEAT_TTL);

    await pool.query(
      `UPDATE workers 
       SET last_heartbeat = NOW(), current_running = $1, status = 'online'
       WHERE id = $2`,
      [currentRunning, workerId]
    );
  }

  async registerWorker(worker: Omit<WorkerInfo, 'last_heartbeat' | 'registered_at'>): Promise<number> {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO workers 
         (tenant_id, name, hostname, ip_address, port, max_parallel, current_running, status, registered_at)
         VALUES ($1, $2, $3, $4, $5, $6, 0, 'online', NOW())
         RETURNING id`,
        [worker.tenant_id, worker.name, worker.hostname, worker.ip_address, worker.port, worker.max_parallel]
      );

      const workerId = result.rows[0].id;

      const key = `worker:registry:${worker.tenant_id}:${workerId}`;
      await db.hset(key, {
        id: workerId.toString(),
        tenant_id: worker.tenant_id.toString(),
        name: worker.name,
        hostname: worker.hostname,
        ip_address: worker.ip_address,
        port: worker.port.toString(),
        max_parallel: worker.max_parallel.toString(),
        current_running: '0',
        last_heartbeat: new Date().toISOString(),
        registered_at: new Date().toISOString()
      });
      await db.pexpire(key, WORKER_HEARTBEAT_TTL);

      await client.query('COMMIT');

      this.workerRegistry.set(`${worker.tenant_id}:${workerId}`, {
        ...worker,
        id: workerId,
        last_heartbeat: new Date(),
        registered_at: new Date(),
        current_running: 0
      });

      return workerId;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export default new StreamDispatcher();
