import { pool } from '../config/database';
import { db } from '../config/redis';
import TimeWheelScheduler from '../services/TimeWheelScheduler';
import DagEngine from '../services/DagEngine';
import StreamDispatcher from '../services/StreamDispatcher';
import crypto from 'crypto';

function encodeCursor(id: number): string {
  return Buffer.from(`cursor:${id}`).toString('base64');
}

function decodeCursor(cursor: string): number | null {
  try {
    const decoded = Buffer.from(cursor, 'base64').toString();
    const match = decoded.match(/^cursor:(\d+)$/);
    return match ? parseInt(match[1]) : null;
  } catch {
    return null;
  }
}

export const root = {
  dashboard: async ({ tenantId }: { tenantId: number }) => {
    const cacheKey = `dashboard:${tenantId}`;
    const cached = await db.get(cacheKey);
    
    if (cached) {
      return JSON.parse(cached);
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const statsResult = await pool.query(
      `SELECT 
         COUNT(*) as total,
         COUNT(CASE WHEN status = 'success' THEN 1 END) as success,
         COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
         AVG(EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) as avg_duration
       FROM task_instances 
       WHERE tenant_id = $1 AND created_at >= $2`,
      [tenantId, todayStart]
    );

    const p99Result = await pool.query(
      `SELECT PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (completed_at - started_at)) * 1000) as p99
       FROM task_instances 
       WHERE tenant_id = $1 AND created_at >= $2 AND completed_at IS NOT NULL`,
      [tenantId, weekAgo]
    );

    const trendResult = await pool.query(
      `SELECT 
         DATE_TRUNC('hour', created_at) as hour,
         COUNT(*) as count
       FROM task_instances 
       WHERE tenant_id = $1 AND created_at >= $2
       GROUP BY hour
       ORDER BY hour`,
      [tenantId, weekAgo]
    );

    const topFailedResult = await pool.query(
      `SELECT 
         t.id as task_id,
         t.name as task_name,
         COUNT(ti.id) as failure_count,
         MAX(ti.completed_at) as last_failure_at
       FROM task_instances ti
       JOIN tasks t ON ti.task_id = t.id
       WHERE ti.tenant_id = $1 AND ti.status = 'failed' AND ti.created_at >= $2
       GROUP BY t.id, t.name
       ORDER BY failure_count DESC
       LIMIT 10`,
      [tenantId, weekAgo]
    );

    const workerResult = await pool.query(
      `SELECT 
         COUNT(*) as total,
         COUNT(CASE WHEN status = 'online' THEN 1 END) as online,
         COUNT(CASE WHEN status = 'offline' THEN 1 END) as offline,
         COALESCE(SUM(current_running), 0) as running_tasks
       FROM workers WHERE tenant_id = $1`,
      [tenantId]
    );

    const recentAlertsResult = await pool.query(
      `SELECT * FROM alert_history 
       WHERE tenant_id = $1 
       ORDER BY triggered_at DESC 
       LIMIT 10`,
      [tenantId]
    );

    const activeWorkflowsResult = await pool.query(
      `SELECT COUNT(*) as count FROM workflow_instances 
       WHERE tenant_id = $1 AND status = 'running'`,
      [tenantId]
    );

    const stats = statsResult.rows[0];
    const total = parseInt(stats.total || 0);
    const success = parseInt(stats.success || 0);
    const failed = parseInt(stats.failed || 0);

    const dashboardData = {
      totalExecutions: total,
      successfulExecutions: success,
      failedExecutions: failed,
      successRate: total > 0 ? (success / total) * 100 : 0,
      avgDurationMs: parseFloat(stats.avg_duration || 0),
      p99DurationMs: parseFloat(p99Result.rows[0].p99 || 0),
      executionTrend: trendResult.rows.map((r: any) => ({
        timestamp: r.hour.toISOString(),
        value: parseInt(r.count)
      })),
      topFailedTasks: topFailedResult.rows.map((r: any) => ({
        taskId: parseInt(r.task_id),
        taskName: r.task_name,
        failureCount: parseInt(r.failure_count),
        lastFailureAt: r.last_failure_at?.toISOString()
      })),
      workerStatus: {
        total: parseInt(workerResult.rows[0].total),
        online: parseInt(workerResult.rows[0].online),
        offline: parseInt(workerResult.rows[0].offline),
        runningTasks: parseInt(workerResult.rows[0].running_tasks)
      },
      recentAlerts: recentAlertsResult.rows.map((a: any) => ({
        id: a.id,
        ruleId: a.rule_id,
        tenantId: a.tenant_id,
        triggeredAt: a.triggered_at.toISOString(),
        triggerValue: parseFloat(a.trigger_value),
        message: a.message,
        acknowledged: a.acknowledged,
        acknowledgedBy: a.acknowledged_by,
        acknowledgedAt: a.acknowledged_at?.toISOString()
      })),
      activeWorkflows: parseInt(activeWorkflowsResult.rows[0].count)
    };

    await db.setex(cacheKey, 60, JSON.stringify(dashboardData));

    return dashboardData;
  },

  tasks: async ({ tenantId, first = 20, after }: { tenantId: number; first?: number; after?: string }) => {
    const afterId = after ? decodeCursor(after) : 0;
    const limit = Math.min(first, 100);

    const result = await pool.query(
      `SELECT * FROM tasks 
       WHERE tenant_id = $1 AND id > $2
       ORDER BY id DESC
       LIMIT $3`,
      [tenantId, afterId, limit + 1]
    );

    const hasNextPage = result.rows.length > limit;
    const rows = result.rows.slice(0, limit);

    const countResult = await pool.query(
      `SELECT COUNT(*) as count FROM tasks WHERE tenant_id = $1`,
      [tenantId]
    );

    return {
      edges: rows.map((task: any) => ({
        cursor: encodeCursor(task.id),
        node: {
          id: task.id,
          tenantId: task.tenant_id,
          name: task.name,
          type: task.type,
          cronExpression: task.cron_expression,
          intervalSeconds: task.interval_seconds,
          delaySeconds: task.delay_seconds,
          handlerKey: task.handler_key,
          params: task.params,
          timeoutSeconds: task.timeout_seconds,
          retryCount: task.retry_count,
          status: task.status,
          tags: task.tags,
          nextRunAt: task.next_run_at?.toISOString(),
          version: task.version || 1,
          missedScheduleStrategy: task.missed_schedule_strategy,
          createdAt: task.created_at.toISOString(),
          updatedAt: task.updated_at.toISOString()
        }
      })),
      pageInfo: {
        hasNextPage,
        hasPreviousPage: afterId > 0,
        startCursor: rows.length > 0 ? encodeCursor(rows[rows.length - 1].id) : null,
        endCursor: rows.length > 0 ? encodeCursor(rows[0].id) : null
      },
      totalCount: parseInt(countResult.rows[0].count)
    };
  },

  task: async ({ id }: { id: number }) => {
    const result = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [id]);
    if (result.rows.length === 0) return null;

    const task = result.rows[0];
    
    const instancesResult = await pool.query(
      `SELECT * FROM task_instances WHERE task_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [id]
    );

    return {
      id: task.id,
      tenantId: task.tenant_id,
      name: task.name,
      type: task.type,
      cronExpression: task.cron_expression,
      intervalSeconds: task.interval_seconds,
      delaySeconds: task.delay_seconds,
      handlerKey: task.handler_key,
      params: task.params,
      timeoutSeconds: task.timeout_seconds,
      retryCount: task.retry_count,
      status: task.status,
      tags: task.tags,
      nextRunAt: task.next_run_at?.toISOString(),
      version: task.version || 1,
      missedScheduleStrategy: task.missed_schedule_strategy,
      createdAt: task.created_at.toISOString(),
      updatedAt: task.updated_at.toISOString(),
      recentInstances: instancesResult.rows.map((ti: any) => ({
        id: ti.id,
        taskId: ti.task_id,
        scheduledAt: ti.scheduled_at.toISOString(),
        startedAt: ti.started_at?.toISOString(),
        completedAt: ti.completed_at?.toISOString(),
        status: ti.status,
        traceId: ti.trace_id,
        retryCount: ti.retry_count,
        workerId: ti.worker_id,
        error: ti.error_message,
        durationMs: ti.completed_at && ti.started_at
          ? (ti.completed_at.getTime() - ti.started_at.getTime())
          : null
      }))
    };
  },

  workflows: async ({ tenantId, first = 20, after }: { tenantId: number; first?: number; after?: string }) => {
    const afterId = after ? decodeCursor(after) : 0;
    const limit = Math.min(first, 100);

    const result = await pool.query(
      `SELECT * FROM workflows 
       WHERE tenant_id = $1 AND id > $2
       ORDER BY id DESC
       LIMIT $3`,
      [tenantId, afterId, limit + 1]
    );

    const hasNextPage = result.rows.length > limit;
    const rows = result.rows.slice(0, limit);

    const countResult = await pool.query(
      `SELECT COUNT(*) as count FROM workflows WHERE tenant_id = $1`,
      [tenantId]
    );

    return {
      edges: rows.map((wf: any) => ({
        cursor: encodeCursor(wf.id),
        node: {
          id: wf.id,
          tenantId: wf.tenant_id,
          name: wf.name,
          description: wf.description,
          version: wf.version,
          status: wf.status,
          createdAt: wf.created_at.toISOString(),
          updatedAt: wf.updated_at.toISOString()
        }
      })),
      pageInfo: {
        hasNextPage,
        hasPreviousPage: afterId > 0,
        startCursor: rows.length > 0 ? encodeCursor(rows[rows.length - 1].id) : null,
        endCursor: rows.length > 0 ? encodeCursor(rows[0].id) : null
      },
      totalCount: parseInt(countResult.rows[0].count)
    };
  },

  workflow: async ({ id }: { id: number }) => {
    const result = await pool.query(`SELECT * FROM workflows WHERE id = $1`, [id]);
    if (result.rows.length === 0) return null;

    const wf = result.rows[0];

    const nodesResult = await pool.query(
      `SELECT * FROM workflow_nodes WHERE workflow_id = $1 ORDER BY id`,
      [id]
    );

    const edgesResult = await pool.query(
      `SELECT * FROM workflow_edges WHERE workflow_id = $1 ORDER BY id`,
      [id]
    );

    const instancesResult = await pool.query(
      `SELECT * FROM workflow_instances WHERE workflow_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [id]
    );

    return {
      id: wf.id,
      tenantId: wf.tenant_id,
      name: wf.name,
      description: wf.description,
      version: wf.version,
      status: wf.status,
      nodes: nodesResult.rows.map((n: any) => ({
        id: n.id,
        workflowId: n.workflow_id,
        name: n.name,
        taskId: n.task_id,
        inDegree: n.in_degree,
        conditionExpression: n.condition_expression,
        positionX: n.position_x,
        positionY: n.position_y
      })),
      edges: edgesResult.rows.map((e: any) => ({
        id: e.id,
        workflowId: e.workflow_id,
        sourceNodeId: e.source_node_id,
        targetNodeId: e.target_node_id,
        conditionExpression: e.condition_expression
      })),
      recentInstances: instancesResult.rows.map((wi: any) => ({
        id: wi.id,
        workflowId: wi.workflow_id,
        version: wi.version,
        status: wi.status,
        triggerType: wi.trigger_type,
        startedAt: wi.started_at.toISOString(),
        completedAt: wi.completed_at?.toISOString(),
        context: wi.context
      })),
      createdAt: wf.created_at.toISOString(),
      updatedAt: wf.updated_at.toISOString()
    };
  },

  workers: async ({ tenantId }: { tenantId: number }) => {
    const result = await pool.query(
      `SELECT * FROM workers WHERE tenant_id = $1 ORDER BY name`,
      [tenantId]
    );

    return result.rows.map((w: any) => ({
      id: w.id,
      tenantId: w.tenant_id,
      name: w.name,
      hostname: w.hostname,
      ipAddress: w.ip_address,
      port: w.port,
      maxParallel: w.max_parallel,
      currentRunning: w.current_running,
      status: w.status,
      lastHeartbeat: w.last_heartbeat.toISOString(),
      registeredAt: w.registered_at.toISOString()
    }));
  },

  deadLetterTasks: async ({ tenantId, first = 20, after }: { tenantId: number; first?: number; after?: string }) => {
    const afterId = after ? decodeCursor(after) : 0;
    const limit = Math.min(first, 100);

    const result = await pool.query(
      `SELECT * FROM dead_letter_tasks 
       WHERE tenant_id = $1 AND id > $2 AND processed = false
       ORDER BY id DESC
       LIMIT $3`,
      [tenantId, afterId, limit + 1]
    );

    const hasNextPage = result.rows.length > limit;
    const rows = result.rows.slice(0, limit);

    const countResult = await pool.query(
      `SELECT COUNT(*) as count FROM dead_letter_tasks WHERE tenant_id = $1 AND processed = false`,
      [tenantId]
    );

    return {
      edges: rows.map((dlq: any) => ({
        cursor: encodeCursor(dlq.id),
        node: {
          id: dlq.id,
          tenantId: dlq.tenant_id,
          taskInstanceId: dlq.task_instance_id,
          taskName: dlq.task_name,
          params: dlq.params,
          failureReason: dlq.failure_reason,
          failedAt: dlq.failed_at.toISOString(),
          retryCount: dlq.retry_count,
          processed: dlq.processed,
          createdAt: dlq.created_at.toISOString()
        }
      })),
      pageInfo: {
        hasNextPage,
        hasPreviousPage: afterId > 0,
        startCursor: rows.length > 0 ? encodeCursor(rows[rows.length - 1].id) : null,
        endCursor: rows.length > 0 ? encodeCursor(rows[0].id) : null
      },
      totalCount: parseInt(countResult.rows[0].count)
    };
  },

  alerts: async ({ tenantId, first = 20, after }: { tenantId: number; first?: number; after?: string }) => {
    const afterId = after ? decodeCursor(after) : 0;
    const limit = Math.min(first, 100);

    const result = await pool.query(
      `SELECT * FROM alert_history 
       WHERE tenant_id = $1 AND id > $2
       ORDER BY id DESC
       LIMIT $3`,
      [tenantId, afterId, limit + 1]
    );

    const hasNextPage = result.rows.length > limit;
    const rows = result.rows.slice(0, limit);

    const countResult = await pool.query(
      `SELECT COUNT(*) as count FROM alert_history WHERE tenant_id = $1`,
      [tenantId]
    );

    return {
      edges: rows.map((a: any) => ({
        cursor: encodeCursor(a.id),
        node: {
          id: a.id,
          ruleId: a.rule_id,
          tenantId: a.tenant_id,
          triggeredAt: a.triggered_at.toISOString(),
          triggerValue: parseFloat(a.trigger_value),
          message: a.message,
          acknowledged: a.acknowledged,
          acknowledgedBy: a.acknowledged_by,
          acknowledgedAt: a.acknowledged_at?.toISOString()
        }
      })),
      pageInfo: {
        hasNextPage,
        hasPreviousPage: afterId > 0,
        startCursor: rows.length > 0 ? encodeCursor(rows[rows.length - 1].id) : null,
        endCursor: rows.length > 0 ? encodeCursor(rows[0].id) : null
      },
      totalCount: parseInt(countResult.rows[0].count)
    };
  },

  calendarEvents: async ({ tenantId, startDate, endDate }: { tenantId: number; startDate: string; endDate: string }) => {
    const result = await pool.query(
      `SELECT * FROM task_calendar 
       WHERE tenant_id = $1 AND start_date >= $2 AND (end_date <= $3 OR end_date IS NULL)
       ORDER BY start_date, start_time`,
      [tenantId, startDate, endDate]
    );

    return result.rows.map((e: any) => ({
      id: e.id,
      tenantId: e.tenant_id,
      type: e.blackout_type,
      startDate: e.start_date.toISOString(),
      endDate: e.end_date?.toISOString(),
      startTime: e.start_time,
      endTime: e.end_time,
      reason: e.reason,
      createdAt: e.created_at.toISOString()
    }));
  },

  createTask: async ({ input, tenantId }: { input: any; tenantId: number }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO tasks 
         (tenant_id, name, type, cron_expression, interval_seconds, delay_seconds,
          handler_key, params, timeout_seconds, retry_count, tags, missed_schedule_strategy, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'paused')
         RETURNING *`,
        [
          tenantId,
          input.name,
          input.type,
          input.cronExpression,
          input.intervalSeconds,
          input.delaySeconds,
          input.handlerKey,
          input.params || {},
          input.timeoutSeconds,
          input.retryCount,
          input.tags || [],
          input.missedScheduleStrategy
        ]
      );

      await client.query('COMMIT');

      const task = result.rows[0];
      return {
        id: task.id,
        tenantId: task.tenant_id,
        name: task.name,
        type: task.type,
        cronExpression: task.cron_expression,
        intervalSeconds: task.interval_seconds,
        delaySeconds: task.delay_seconds,
        handlerKey: task.handler_key,
        params: task.params,
        timeoutSeconds: task.timeout_seconds,
        retryCount: task.retry_count,
        status: task.status,
        tags: task.tags,
        nextRunAt: task.next_run_at?.toISOString(),
        version: task.version || 1,
        missedScheduleStrategy: task.missed_schedule_strategy,
        createdAt: task.created_at.toISOString(),
        updatedAt: task.updated_at.toISOString()
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  updateTask: async ({ id, input }: { id: number; input: any }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (input.name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(input.name);
      }
      if (input.cronExpression !== undefined) {
        updates.push(`cron_expression = $${paramIndex++}`);
        values.push(input.cronExpression);
      }
      if (input.intervalSeconds !== undefined) {
        updates.push(`interval_seconds = $${paramIndex++}`);
        values.push(input.intervalSeconds);
      }
      if (input.params !== undefined) {
        updates.push(`params = $${paramIndex++}`);
        values.push(input.params);
      }
      if (input.timeoutSeconds !== undefined) {
        updates.push(`timeout_seconds = $${paramIndex++}`);
        values.push(input.timeoutSeconds);
      }
      if (input.retryCount !== undefined) {
        updates.push(`retry_count = $${paramIndex++}`);
        values.push(input.retryCount);
      }
      if (input.status !== undefined) {
        updates.push(`status = $${paramIndex++}`);
        values.push(input.status);
      }
      if (input.tags !== undefined) {
        updates.push(`tags = $${paramIndex++}`);
        values.push(input.tags);
      }

      if (updates.length === 0) {
        throw new Error('No fields to update');
      }

      updates.push(`updated_at = NOW()`);
      values.push(id);

      const result = await client.query(
        `UPDATE tasks SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
        values
      );

      if (result.rows.length === 0) {
        throw new Error('Task not found');
      }

      await client.query('COMMIT');

      const task = result.rows[0];

      if (input.status === 'active') {
        await TimeWheelScheduler.registerTask(task);
      } else {
        await TimeWheelScheduler.unregisterTask(id);
      }

      return {
        id: task.id,
        tenantId: task.tenant_id,
        name: task.name,
        type: task.type,
        cronExpression: task.cron_expression,
        intervalSeconds: task.interval_seconds,
        delaySeconds: task.delay_seconds,
        handlerKey: task.handler_key,
        params: task.params,
        timeoutSeconds: task.timeout_seconds,
        retryCount: task.retry_count,
        status: task.status,
        tags: task.tags,
        nextRunAt: task.next_run_at?.toISOString(),
        version: task.version || 1,
        missedScheduleStrategy: task.missed_schedule_strategy,
        createdAt: task.created_at.toISOString(),
        updatedAt: task.updated_at.toISOString()
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  deleteTask: async ({ id }: { id: number }) => {
    await pool.query(`DELETE FROM tasks WHERE id = $1`, [id]);
    await TimeWheelScheduler.unregisterTask(id);
    return true;
  },

  triggerTask: async ({ id, userId }: { id: number; userId?: number }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const taskResult = await client.query(`SELECT * FROM tasks WHERE id = $1`, [id]);
      if (taskResult.rows.length === 0) {
        throw new Error('Task not found');
      }

      const task = taskResult.rows[0];

      const instanceResult = await client.query(
        `INSERT INTO task_instances 
         (tenant_id, task_id, scheduled_at, status, trace_id, retry_count, max_retry_count)
         VALUES ($1, $2, NOW(), 'pending', $3, 0, $4)
         RETURNING *`,
        [task.tenant_id, id, crypto.randomUUID(), task.retry_count]
      );

      await client.query('COMMIT');

      await db.lpush(`task:dispatch:${id % 1000}`, JSON.stringify({
        instance_id: instanceResult.rows[0].id,
        task_id: id,
        created_at: Date.now()
      }));

      const instance = instanceResult.rows[0];
      return {
        id: instance.id,
        taskId: instance.task_id,
        scheduledAt: instance.scheduled_at.toISOString(),
        status: instance.status,
        traceId: instance.trace_id,
        retryCount: instance.retry_count
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  createWorkflow: async ({ input, tenantId }: { input: any; tenantId: number }) => {
    const result = await pool.query(
      `INSERT INTO workflows (tenant_id, name, description, version, status)
       VALUES ($1, $2, $3, 1, 'draft')
       RETURNING *`,
      [tenantId, input.name, input.description]
    );

    const wf = result.rows[0];
    return {
      id: wf.id,
      tenantId: wf.tenant_id,
      name: wf.name,
      description: wf.description,
      version: wf.version,
      status: wf.status,
      nodes: [],
      edges: [],
      createdAt: wf.created_at.toISOString(),
      updatedAt: wf.updated_at.toISOString()
    };
  },

  publishWorkflow: async ({ id }: { id: number }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `UPDATE workflows SET status = 'published', version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [id]
      );

      if (result.rows.length === 0) {
        throw new Error('Workflow not found');
      }

      await client.query('COMMIT');

      await DagEngine.invalidateTopologyCache(id);

      const wf = result.rows[0];
      return {
        id: wf.id,
        tenantId: wf.tenant_id,
        name: wf.name,
        description: wf.description,
        version: wf.version,
        status: wf.status,
        createdAt: wf.created_at.toISOString(),
        updatedAt: wf.updated_at.toISOString()
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  triggerWorkflow: async ({ id, initialContext, tenantId, userId }: { id: number; initialContext?: any; tenantId: number; userId?: number }) => {
    const workflowInstanceId = await DagEngine.triggerWorkflow(
      id,
      tenantId,
      'manual',
      userId,
      initialContext
    );

    const result = await pool.query(
      `SELECT * FROM workflow_instances WHERE id = $1`,
      [workflowInstanceId]
    );

    const instance = result.rows[0];
    return {
      id: instance.id,
      workflowId: instance.workflow_id,
      version: instance.version,
      status: instance.status,
      triggerType: instance.trigger_type,
      startedAt: instance.started_at.toISOString(),
      context: instance.context
    };
  },

  addWorkflowNode: async ({ workflowId, input }: { workflowId: number; input: any }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO workflow_nodes 
         (workflow_id, name, task_id, in_degree, out_degree, position_x, position_y)
         VALUES ($1, $2, $3, 0, 0, $4, $5)
         RETURNING *`,
        [workflowId, input.name, input.taskId, input.positionX, input.positionY]
      );

      await client.query(
        `UPDATE workflows SET updated_at = NOW() WHERE id = $1`,
        [workflowId]
      );

      await client.query('COMMIT');

      const node = result.rows[0];
      return {
        id: node.id,
        workflowId: node.workflow_id,
        name: node.name,
        taskId: node.task_id,
        inDegree: node.in_degree,
        conditionExpression: node.condition_expression,
        positionX: node.position_x,
        positionY: node.position_y
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  addWorkflowEdge: async ({ workflowId, input }: { workflowId: number; input: any }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO workflow_edges 
         (workflow_id, source_node_id, target_node_id, condition_expression)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [workflowId, input.sourceNodeId, input.targetNodeId, input.conditionExpression]
      );

      await client.query(
        `UPDATE workflow_nodes SET out_degree = out_degree + 1 WHERE id = $1`,
        [input.sourceNodeId]
      );

      await client.query(
        `UPDATE workflow_nodes SET in_degree = in_degree + 1 WHERE id = $1`,
        [input.targetNodeId]
      );

      await client.query(
        `UPDATE workflows SET updated_at = NOW() WHERE id = $1`,
        [workflowId]
      );

      await client.query('COMMIT');

      await DagEngine.invalidateTopologyCache(workflowId);

      const edge = result.rows[0];
      return {
        id: edge.id,
        workflowId: edge.workflow_id,
        sourceNodeId: edge.source_node_id,
        targetNodeId: edge.target_node_id,
        conditionExpression: edge.condition_expression
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  createTenant: async ({ input }: { input: any }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const tenantResult = await client.query(
        `INSERT INTO tenants (name, contact_email, status)
         VALUES ($1, $2, 'active')
         RETURNING *`,
        [input.name, input.contactEmail]
      );

      const tenant = tenantResult.rows[0];

      await client.query(
        `INSERT INTO tenant_quotas 
         (tenant_id, max_tasks, max_parallel_executions, max_monthly_executions, current_tasks, current_parallel_executions, monthly_executions)
         VALUES ($1, 100, 50, 100000, 0, 0, 0)`,
        [tenant.id]
      );

      await client.query('COMMIT');

      return {
        id: tenant.id,
        name: tenant.name,
        contactEmail: tenant.contact_email,
        status: tenant.status,
        createdAt: tenant.created_at.toISOString()
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  updateTenantQuota: async ({ id, input }: { id: number; input: any }) => {
    const result = await pool.query(
      `UPDATE tenant_quotas 
       SET max_tasks = $1, max_parallel_executions = $2, max_monthly_executions = $3, quota_updated_at = NOW()
       WHERE tenant_id = $4
       RETURNING *`,
      [input.maxTasks, input.maxParallelExecutions, input.maxMonthlyExecutions, id]
    );

    if (result.rows.length === 0) {
      throw new Error('Tenant not found');
    }

    const quota = result.rows[0];
    return {
      id: quota.id,
      tenantId: quota.tenant_id,
      maxTasks: quota.max_tasks,
      maxParallelExecutions: quota.max_parallel_executions,
      maxMonthlyExecutions: quota.max_monthly_executions,
      currentTasks: quota.current_tasks,
      currentParallelExecutions: quota.current_parallel_executions,
      monthlyExecutions: quota.monthly_executions
    };
  },

  createAlertRule: async ({ input, tenantId }: { input: any; tenantId: number }) => {
    const result = await pool.query(
      `INSERT INTO alert_rules 
       (tenant_id, name, type, threshold, evaluation_period_seconds, notification_channel, notification_address, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'enabled')
       RETURNING *`,
      [
        tenantId,
        input.name,
        input.type,
        input.threshold,
        input.evaluationPeriodSeconds,
        input.notificationChannel,
        input.notificationAddress
      ]
    );

    const rule = result.rows[0];
    return {
      id: rule.id,
      tenantId: rule.tenant_id,
      name: rule.name,
      type: rule.type,
      threshold: parseFloat(rule.threshold),
      evaluationPeriodSeconds: rule.evaluation_period_seconds,
      notificationChannel: rule.notification_channel,
      notificationAddress: rule.notification_address,
      status: rule.status,
      createdAt: rule.created_at.toISOString()
    };
  },

  acknowledgeAlert: async ({ id, userId }: { id: number; userId?: number }) => {
    const result = await pool.query(
      `UPDATE alert_history 
       SET acknowledged = true, acknowledged_by = $1, acknowledged_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [userId, id]
    );

    if (result.rows.length === 0) {
      throw new Error('Alert not found');
    }

    const alert = result.rows[0];
    return {
      id: alert.id,
      ruleId: alert.rule_id,
      tenantId: alert.tenant_id,
      triggeredAt: alert.triggered_at.toISOString(),
      triggerValue: parseFloat(alert.trigger_value),
      message: alert.message,
      acknowledged: alert.acknowledged,
      acknowledgedBy: alert.acknowledged_by,
      acknowledgedAt: alert.acknowledged_at?.toISOString()
    };
  },

  addBlackoutPeriod: async ({ input, tenantId }: { input: any; tenantId: number }) => {
    const result = await pool.query(
      `INSERT INTO task_calendar 
       (tenant_id, blackout_type, start_date, end_date, start_time, end_time, reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [tenantId, input.type, input.startDate, input.endDate, input.startTime, input.endTime, input.reason]
    );

    const event = result.rows[0];
    return {
      id: event.id,
      tenantId: event.tenant_id,
      type: event.blackout_type,
      startDate: event.start_date.toISOString(),
      endDate: event.end_date?.toISOString(),
      startTime: event.start_time,
      endTime: event.end_time,
      reason: event.reason,
      createdAt: event.created_at.toISOString()
    };
  },

  removeBlackoutPeriod: async ({ id }: { id: number }) => {
    await pool.query(`DELETE FROM task_calendar WHERE id = $1`, [id]);
    return true;
  },

  retryDeadLetterTask: async ({ id }: { id: number }) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const dlqResult = await client.query(
        `SELECT * FROM dead_letter_tasks WHERE id = $1`,
        [id]
      );

      if (dlqResult.rows.length === 0) {
        throw new Error('Dead letter task not found');
      }

      const dlq = dlqResult.rows[0];

      const taskResult = await client.query(
        `SELECT * FROM tasks WHERE id = (SELECT task_id FROM task_instances WHERE id = $1)`,
        [dlq.task_instance_id]
      );

      if (taskResult.rows.length === 0) {
        throw new Error('Task not found');
      }

      const task = taskResult.rows[0];

      const newInstanceResult = await client.query(
        `INSERT INTO task_instances 
         (tenant_id, task_id, scheduled_at, status, trace_id, retry_count, max_retry_count)
         VALUES ($1, $2, NOW(), 'pending', $3, $4, $5)
         RETURNING id`,
        [dlq.tenant_id, task.id, crypto.randomUUID(), dlq.retry_count + 1, task.retry_count]
      );

      await client.query(
        `UPDATE dead_letter_tasks SET processed = true WHERE id = $1`,
        [id]
      );

      await client.query('COMMIT');

      await db.lpush(`task:dispatch:${task.id % 1000}`, JSON.stringify({
        instance_id: newInstanceResult.rows[0].id,
        task_id: task.id,
        created_at: Date.now()
      }));

      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  ignoreDeadLetterTask: async ({ id }: { id: number }) => {
    await pool.query(
      `UPDATE dead_letter_tasks SET processed = true WHERE id = $1`,
      [id]
    );
    return true;
  },

  registerWorker: async ({ input }: { input: any }) => {
    const workerId = await StreamDispatcher.registerWorker({
      tenant_id: input.tenantId,
      name: input.name,
      hostname: input.hostname,
      ip_address: input.ipAddress,
      port: input.port,
      max_parallel: input.maxParallel,
      current_running: 0
    });

    const result = await pool.query(
      `SELECT * FROM workers WHERE id = $1`,
      [workerId]
    );

    const worker = result.rows[0];
    return {
      id: worker.id,
      tenantId: worker.tenant_id,
      name: worker.name,
      hostname: worker.hostname,
      ipAddress: worker.ip_address,
      port: worker.port,
      maxParallel: worker.max_parallel,
      currentRunning: worker.current_running,
      status: worker.status,
      lastHeartbeat: worker.last_heartbeat.toISOString(),
      registeredAt: worker.registered_at.toISOString()
    };
  }
};
