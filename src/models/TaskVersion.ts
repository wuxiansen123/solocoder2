import { db } from '../config';

export interface TaskVersion {
  id?: number;
  task_id: number;
  version: number;
  handler_code_base64?: string;
  params?: Record<string, any>;
  created_by?: number;
  status: 'testing' | 'released' | 'archived';
  created_at?: Date;
}

export interface CanaryConfig {
  id?: number;
  task_id: number;
  version_id: number;
  weight_percent: number;
  status: 'active' | 'paused' | 'rolled_back';
  created_by?: number;
  created_at?: Date;
  updated_at?: Date;
}

export interface CanaryStats {
  id?: number;
  canary_config_id: number;
  version_id: number;
  total_executions: number;
  success_count: number;
  failed_count: number;
  avg_duration_ms: number;
  aggregated_at?: Date;
}

export const createTaskVersion = async (
  taskId: number,
  handlerCodeBase64: string,
  params: Record<string, any>,
  createdBy: number
): Promise<TaskVersion> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const maxResult = await client.query(
      'SELECT COALESCE(MAX(version), 0) as max_version FROM task_versions WHERE task_id = $1',
      [taskId]
    );
    const newVersion = maxResult.rows[0].max_version + 1;

    const result = await client.query(
      `INSERT INTO task_versions 
       (task_id, version, handler_code_base64, params, created_by, status, created_at)
       VALUES ($1, $2, $3, $4, $5, 'testing', NOW())
       RETURNING *`,
      [taskId, newVersion, handlerCodeBase64, JSON.stringify(params), createdBy]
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

export const getTaskVersions = async (taskId: number): Promise<TaskVersion[]> => {
  const result = await db.query(
    'SELECT * FROM task_versions WHERE task_id = $1 ORDER BY version DESC',
    [taskId]
  );
  return result.rows;
};

export const getTaskVersionById = async (taskId: number, versionId: number): Promise<TaskVersion | null> => {
  const result = await db.query(
    'SELECT * FROM task_versions WHERE task_id = $1 AND id = $2',
    [taskId, versionId]
  );
  return result.rows[0] || null;
};

export const archiveTaskVersion = async (taskId: number, versionId: number): Promise<boolean> => {
  const result = await db.query(
    "UPDATE task_versions SET status = 'archived' WHERE task_id = $1 AND id = $2",
    [taskId, versionId]
  );
  return result.rowCount > 0;
};

export const createCanaryConfig = async (
  taskId: number,
  versionId: number,
  weightPercent: number,
  createdBy: number
): Promise<CanaryConfig> => {
  const result = await db.query(
    `INSERT INTO canary_configs 
     (task_id, version_id, weight_percent, status, created_by, created_at, updated_at)
     VALUES ($1, $2, $3, 'active', $4, NOW(), NOW())
     RETURNING *`,
    [taskId, versionId, weightPercent, createdBy]
  );
  return result.rows[0];
};

export const updateCanaryWeight = async (
  canaryConfigId: number,
  weightPercent: number
): Promise<CanaryConfig | null> => {
  const result = await db.query(
    `UPDATE canary_configs 
     SET weight_percent = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [weightPercent, canaryConfigId]
  );
  return result.rows[0] || null;
};

export const rollbackCanary = async (canaryConfigId: number): Promise<CanaryConfig | null> => {
  const result = await db.query(
    `UPDATE canary_configs 
     SET status = 'rolled_back', weight_percent = 0, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [canaryConfigId]
  );
  return result.rows[0] || null;
};

export const getActiveCanaryConfig = async (taskId: number): Promise<CanaryConfig | null> => {
  const result = await db.query(
    "SELECT * FROM canary_configs WHERE task_id = $1 AND status = 'active' ORDER BY created_at DESC LIMIT 1",
    [taskId]
  );
  return result.rows[0] || null;
};

export const selectVersionForExecution = async (taskId: number): Promise<number | null> => {
  const canaryConfig = await getActiveCanaryConfig(taskId);

  if (!canaryConfig) {
    const result = await db.query(
      "SELECT id FROM task_versions WHERE task_id = $1 AND status = 'released' ORDER BY version DESC LIMIT 1",
      [taskId]
    );
    return result.rows[0]?.id || null;
  }

  const random = Math.random() * 100;
  if (random < canaryConfig.weight_percent) {
    return canaryConfig.version_id;
  }

  const result = await db.query(
    "SELECT id FROM task_versions WHERE task_id = $1 AND status = 'released' AND id != $2 ORDER BY version DESC LIMIT 1",
    [taskId, canaryConfig.version_id]
  );
  return result.rows[0]?.id || canaryConfig.version_id;
};

export const recordCanaryExecution = async (
  versionId: number,
  success: boolean,
  durationMs: number
) => {
  const canaryResult = await db.query(
    "SELECT id FROM canary_configs WHERE version_id = $1 AND status = 'active'",
    [versionId]
  );

  if (canaryResult.rows.length === 0) {
    return;
  }

  const canaryConfigId = canaryResult.rows[0].id;
  const hourStart = new Date();
  hourStart.setMinutes(0, 0, 0);

  await db.query(
    `INSERT INTO canary_stats 
     (canary_config_id, version_id, total_executions, success_count, failed_count, avg_duration_ms, aggregated_at)
     VALUES ($1, $2, 1, $3, $4, $5, $6)
     ON CONFLICT (canary_config_id, version_id, aggregated_at)
     DO UPDATE SET 
       total_executions = canary_stats.total_executions + 1,
       success_count = canary_stats.success_count + EXCLUDED.success_count,
       failed_count = canary_stats.failed_count + EXCLUDED.failed_count,
       avg_duration_ms = (
         (canary_stats.avg_duration_ms * canary_stats.total_executions) + EXCLUDED.avg_duration_ms
       ) / (canary_stats.total_executions + 1)`,
    [
      canaryConfigId,
      versionId,
      success ? 1 : 0,
      success ? 0 : 1,
      durationMs,
      hourStart
    ]
  );
};

export const checkCanaryHealth = async (canaryConfigId: number): Promise<{
  failureRate: number;
  shouldRollback: boolean;
  stats: any;
}> => {
  const result = await db.query(
    `SELECT 
       SUM(total_executions) as total_executions,
       SUM(success_count) as success_count,
       SUM(failed_count) as failed_count,
       AVG(avg_duration_ms) as avg_duration_ms
     FROM canary_stats
     WHERE canary_config_id = $1 AND aggregated_at >= NOW() - INTERVAL '1 hour'`,
    [canaryConfigId]
  );

  const stats = result.rows[0];
  const total = parseInt(stats.total_executions || 0);
  const failed = parseInt(stats.failed_count || 0);
  const failureRate = total > 0 ? (failed / total) * 100 : 0;

  return {
    failureRate,
    shouldRollback: total >= 10 && failureRate > 5,
    stats
  };
};

export const compareVersions = async (taskId: number, version1Id: number, version2Id: number) => {
  const v1Result = await db.query(
    'SELECT * FROM task_versions WHERE task_id = $1 AND id = $2',
    [taskId, version1Id]
  );
  const v2Result = await db.query(
    'SELECT * FROM task_versions WHERE task_id = $1 AND id = $2',
    [taskId, version2Id]
  );

  if (v1Result.rows.length === 0 || v2Result.rows.length === 0) {
    return null;
  }

  const v1 = v1Result.rows[0];
  const v2 = v2Result.rows[0];

  const params1 = typeof v1.params === 'string' ? JSON.parse(v1.params) : v1.params;
  const params2 = typeof v2.params === 'string' ? JSON.parse(v2.params) : v2.params;

  const paramsDiff: Record<string, { old: any; new: any }> = {};
  const allKeys = new Set([...Object.keys(params1 || {}), ...Object.keys(params2 || {})]);

  for (const key of allKeys) {
    if (JSON.stringify(params1?.[key]) !== JSON.stringify(params2?.[key])) {
      paramsDiff[key] = {
        old: params1?.[key],
        new: params2?.[key]
      };
    }
  }

  return {
    version1: {
      id: v1.id,
      version: v1.version,
      status: v1.status,
      created_at: v1.created_at
    },
    version2: {
      id: v2.id,
      version: v2.version,
      status: v2.status,
      created_at: v2.created_at
    },
    handler_changed: v1.handler_code_base64 !== v2.handler_code_base64,
    params_diff: paramsDiff
  };
};

export const releaseVersion = async (taskId: number, versionId: number): Promise<boolean> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      "UPDATE task_versions SET status = 'archived' WHERE task_id = $1 AND status = 'released'",
      [taskId]
    );

    const result = await client.query(
      "UPDATE task_versions SET status = 'released' WHERE task_id = $1 AND id = $2 RETURNING *",
      [taskId, versionId]
    );

    await client.query('COMMIT');
    return result.rowCount > 0;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
