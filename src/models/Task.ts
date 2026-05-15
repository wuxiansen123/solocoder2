import { db } from '../config';
import cronParser from 'cron-parser';

export interface Task {
  id?: number;
  tenant_id: number;
  name: string;
  type: 'cron' | 'interval' | 'delay';
  cron_expression?: string;
  interval_seconds?: number;
  delay_seconds?: number;
  handler_key: string;
  params: Record<string, any>;
  timeout_seconds: number;
  retry_count: number;
  retry_interval_seconds: number;
  status: 'active' | 'paused';
  tags: string[];
  missed_schedule_strategy?: 'compensate' | 'skip' | 'wait_next';
  next_run_at?: Date;
  created_at?: Date;
  updated_at?: Date;
}

export const validateCronExpression = (cron: string): boolean => {
  try {
    cronParser.parseExpression(cron);
    return true;
  } catch {
    return false;
  }
};

export const calculateNextRun = (task: Task): Date | null => {
  if (task.type === 'cron' && task.cron_expression) {
    try {
      const interval = cronParser.parseExpression(task.cron_expression);
      return interval.next().toDate();
    } catch {
      return null;
    }
  } else if (task.type === 'interval' && task.interval_seconds) {
    return new Date(Date.now() + task.interval_seconds * 1000);
  } else if (task.type === 'delay' && task.delay_seconds) {
    return new Date(Date.now() + task.delay_seconds * 1000);
  }
  return null;
};

export const createTask = async (task: Omit<Task, 'id' | 'created_at' | 'updated_at'>): Promise<Task> => {
  const next_run_at = task.status === 'active' ? calculateNextRun(task) : null;
  
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    
    const result = await client.query(
      `INSERT INTO tasks (tenant_id, name, type, cron_expression, interval_seconds, delay_seconds, 
                          handler_key, params, timeout_seconds, retry_count, retry_interval_seconds, 
                          status, tags, missed_schedule_strategy, next_run_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
       RETURNING *`,
      [
        task.tenant_id,
        task.name,
        task.type,
        task.cron_expression,
        task.interval_seconds,
        task.delay_seconds,
        task.handler_key,
        JSON.stringify(task.params),
        task.timeout_seconds,
        task.retry_count,
        task.retry_interval_seconds,
        task.status,
        JSON.stringify(task.tags),
        task.missed_schedule_strategy || 'compensate',
        next_run_at
      ]
    );

    await client.query(
      `UPDATE tenant_quotas SET current_tasks = current_tasks + 1 WHERE tenant_id = $1`,
      [task.tenant_id]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateTask = async (tenantId: number, id: number, task: Partial<Task>): Promise<Task | null> => {
  const existing = await getTaskById(tenantId, id);
  if (!existing) return null;

  const updated = { ...existing, ...task };
  const next_run_at = updated.status === 'active' ? calculateNextRun(updated) : null;

  const result = await db.query(
    `UPDATE tasks 
     SET name = $1, type = $2, cron_expression = $3, interval_seconds = $4, 
         delay_seconds = $5, handler_key = $6, params = $7, timeout_seconds = $8,
         retry_count = $9, retry_interval_seconds = $10, status = $11, tags = $12,
         missed_schedule_strategy = $13, next_run_at = $14, updated_at = NOW()
     WHERE id = $15 AND tenant_id = $16
     RETURNING *`,
    [
      updated.name,
      updated.type,
      updated.cron_expression,
      updated.interval_seconds,
      updated.delay_seconds,
      updated.handler_key,
      JSON.stringify(updated.params),
      updated.timeout_seconds,
      updated.retry_count,
      updated.retry_interval_seconds,
      updated.status,
      JSON.stringify(updated.tags),
      updated.missed_schedule_strategy || 'compensate',
      next_run_at,
      id,
      tenantId
    ]
  );

  return result.rows[0] || null;
};

export const deleteTask = async (tenantId: number, id: number): Promise<boolean> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE tasks SET status = 'paused', updated_at = NOW() WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );

    if (result.rowCount && result.rowCount > 0) {
      await client.query(
        `UPDATE tenant_quotas SET current_tasks = GREATEST(0, current_tasks - 1) WHERE tenant_id = $1`,
        [tenantId]
      );
    }

    await client.query('COMMIT');
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getTaskById = async (tenantId: number, id: number): Promise<Task | null> => {
  const result = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
  return result.rows[0] || null;
};

export interface TaskListParams {
  tenant_id: number;
  name?: string;
  type?: string;
  status?: string;
  tags?: string[];
  cursor?: number;
  limit?: number;
}

export const listTasks = async (params: TaskListParams) => {
  const conditions: string[] = ['tenant_id = $1'];
  const values: any[] = [params.tenant_id];
  let paramIndex = 2;

  if (params.name) {
    conditions.push(`name ILIKE $${paramIndex}`);
    values.push(`%${params.name}%`);
    paramIndex++;
  }

  if (params.type) {
    conditions.push(`type = $${paramIndex}`);
    values.push(params.type);
    paramIndex++;
  }

  if (params.status) {
    conditions.push(`status = $${paramIndex}`);
    values.push(params.status);
    paramIndex++;
  }

  if (params.tags && params.tags.length > 0) {
    conditions.push(`tags @> $${paramIndex}`);
    values.push(JSON.stringify(params.tags));
    paramIndex++;
  }

  if (params.cursor) {
    conditions.push(`id < $${paramIndex}`);
    values.push(params.cursor);
    paramIndex++;
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const limit = params.limit || 20;

  const result = await db.query(
    `SELECT * FROM tasks ${whereClause} ORDER BY id DESC LIMIT $${paramIndex}`,
    [...values, limit]
  );

  const nextCursor = result.rows.length === limit ? result.rows[result.rows.length - 1].id : null;

  return {
    data: result.rows,
    next_cursor: nextCursor
  };
};
