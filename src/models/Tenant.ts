import { db } from '../config';

export interface Tenant {
  id?: number;
  name: string;
  contact_email?: string;
  status: 'active' | 'disabled';
  created_at?: Date;
}

export interface TenantQuota {
  id?: number;
  tenant_id: number;
  max_tasks: number;
  max_parallel_executions: number;
  max_monthly_executions: number;
  current_tasks: number;
  current_parallel_executions: number;
  monthly_executions: number;
  quota_updated_at?: Date;
  created_at?: Date;
}

export const createTenant = async (tenant: Omit<Tenant, 'id' | 'created_at'>): Promise<Tenant> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO tenants (name, contact_email, status, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *`,
      [tenant.name, tenant.contact_email, tenant.status || 'active']
    );

    const newTenant = result.rows[0];

    await client.query(
      `INSERT INTO tenant_quotas (tenant_id, max_tasks, max_parallel_executions, max_monthly_executions,
                                  current_tasks, current_parallel_executions, monthly_executions, created_at)
       VALUES ($1, 100, 50, 100000, 0, 0, 0, NOW())`,
      [newTenant.id]
    );

    await client.query('COMMIT');
    return newTenant;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateTenantQuota = async (
  tenantId: number,
  quota: Partial<Pick<TenantQuota, 'max_tasks' | 'max_parallel_executions' | 'max_monthly_executions'>>
): Promise<TenantQuota | null> => {
  const result = await db.query(
    `UPDATE tenant_quotas
     SET max_tasks = $1, max_parallel_executions = $2, max_monthly_executions = $3, quota_updated_at = NOW()
     WHERE tenant_id = $4
     RETURNING *`,
    [quota.max_tasks, quota.max_parallel_executions, quota.max_monthly_executions, tenantId]
  );
  return result.rows[0] || null;
};

export const getTenantById = async (id: number): Promise<Tenant | null> => {
  const result = await db.query('SELECT * FROM tenants WHERE id = $1', [id]);
  return result.rows[0] || null;
};

export const getTenantQuota = async (tenantId: number): Promise<TenantQuota | null> => {
  const result = await db.query('SELECT * FROM tenant_quotas WHERE tenant_id = $1', [tenantId]);
  return result.rows[0] || null;
};

export const listTenants = async (): Promise<Tenant[]> => {
  const result = await db.query('SELECT * FROM tenants ORDER BY created_at DESC');
  return result.rows;
};

export const getTenantStats = async (tenantId: number) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const taskResult = await db.query(
    `SELECT COUNT(*) as total_tasks,
            COUNT(CASE WHEN status = 'active' THEN 1 END) as active_tasks
     FROM tasks WHERE tenant_id = $1`,
    [tenantId]
  );

  const execResult = await db.query(
    `SELECT COUNT(*) as today_executions,
            COUNT(CASE WHEN status = 'success' THEN 1 END) as success_count,
            COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_count,
            AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration
     FROM task_instances WHERE tenant_id = $1 AND created_at >= $2`,
    [tenantId, startOfDay]
  );

  const monthlyResult = await db.query(
    `SELECT COUNT(*) as monthly_executions
     FROM task_instances WHERE tenant_id = $1 AND created_at >= $2`,
    [tenantId, startOfMonth]
  );

  const workerResult = await db.query(
    `SELECT COUNT(*) as total_workers,
            COUNT(CASE WHEN status = 'online' THEN 1 END) as online_workers
     FROM workers WHERE tenant_id = $1`,
    [tenantId]
  );

  return {
    tasks: {
      total: parseInt(taskResult.rows[0].total_tasks || 0),
      active: parseInt(taskResult.rows[0].active_tasks || 0)
    },
    executions: {
      today: parseInt(execResult.rows[0].today_executions || 0),
      success: parseInt(execResult.rows[0].success_count || 0),
      failed: parseInt(execResult.rows[0].failed_count || 0),
      avg_duration: parseFloat(execResult.rows[0].avg_duration || 0)
    },
    monthly_executions: parseInt(monthlyResult.rows[0].monthly_executions || 0),
    workers: {
      total: parseInt(workerResult.rows[0].total_workers || 0),
      online: parseInt(workerResult.rows[0].online_workers || 0)
    }
  };
}
