import { db } from '../config';
import axios from 'axios';
import nodemailer from 'nodemailer';

export interface AlertRule {
  id?: number;
  tenant_id: number;
  name: string;
  type: 'failure_rate' | 'latency' | 'worker_offline';
  threshold: number;
  evaluation_period_seconds: number;
  notification_channel: 'webhook' | 'email';
  notification_address: string;
  status: 'enabled' | 'disabled';
  created_at?: Date;
}

export interface AlertHistory {
  id?: number;
  rule_id: number;
  triggered_at?: Date;
  triggered_value: number;
  message: string;
  acknowledged: boolean;
  acknowledged_by?: number;
  acknowledged_at?: Date;
}

export const createAlertRule = async (rule: Omit<AlertRule, 'id' | 'created_at'>): Promise<AlertRule> => {
  const result = await db.query(
    `INSERT INTO alert_rules 
     (tenant_id, name, type, threshold, evaluation_period_seconds, notification_channel, notification_address, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     RETURNING *`,
    [
      rule.tenant_id,
      rule.name,
      rule.type,
      rule.threshold,
      rule.evaluation_period_seconds,
      rule.notification_channel,
      rule.notification_address,
      rule.status || 'enabled'
    ]
  );
  return result.rows[0];
};

export const updateAlertRule = async (
  tenantId: number,
  ruleId: number,
  updates: Partial<AlertRule>
): Promise<AlertRule | null> => {
  const setClauses: string[] = [];
  const params: any[] = [];
  let paramIndex = 1;

  if (updates.name) {
    setClauses.push(`name = $${paramIndex}`);
    params.push(updates.name);
    paramIndex++;
  }
  if (updates.threshold !== undefined) {
    setClauses.push(`threshold = $${paramIndex}`);
    params.push(updates.threshold);
    paramIndex++;
  }
  if (updates.evaluation_period_seconds) {
    setClauses.push(`evaluation_period_seconds = $${paramIndex}`);
    params.push(updates.evaluation_period_seconds);
    paramIndex++;
  }
  if (updates.notification_channel) {
    setClauses.push(`notification_channel = $${paramIndex}`);
    params.push(updates.notification_channel);
    paramIndex++;
  }
  if (updates.notification_address) {
    setClauses.push(`notification_address = $${paramIndex}`);
    params.push(updates.notification_address);
    paramIndex++;
  }
  if (updates.status) {
    setClauses.push(`status = $${paramIndex}`);
    params.push(updates.status);
    paramIndex++;
  }

  if (setClauses.length === 0) {
    return getAlertRuleById(tenantId, ruleId);
  }

  params.push(ruleId);
  params.push(tenantId);

  const result = await db.query(
    `UPDATE alert_rules SET ${setClauses.join(', ')} WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1} RETURNING *`,
    params
  );
  return result.rows[0] || null;
};

export const deleteAlertRule = async (tenantId: number, ruleId: number): Promise<boolean> => {
  const result = await db.query(
    'DELETE FROM alert_rules WHERE id = $1 AND tenant_id = $2',
    [ruleId, tenantId]
  );
  return result.rowCount > 0;
};

export const getAlertRuleById = async (tenantId: number, ruleId: number): Promise<AlertRule | null> => {
  const result = await db.query(
    'SELECT * FROM alert_rules WHERE id = $1 AND tenant_id = $2',
    [ruleId, tenantId]
  );
  return result.rows[0] || null;
};

export const listAlertRules = async (tenantId: number): Promise<AlertRule[]> => {
  const result = await db.query(
    'SELECT * FROM alert_rules WHERE tenant_id = $1 ORDER BY created_at DESC',
    [tenantId]
  );
  return result.rows;
};

export const createAlertHistory = async (history: Omit<AlertHistory, 'id' | 'triggered_at'>): Promise<AlertHistory> => {
  const result = await db.query(
    `INSERT INTO alert_history 
     (rule_id, triggered_value, message, acknowledged, created_at)
     VALUES ($1, $2, $3, $4, NOW())
     RETURNING *`,
    [history.rule_id, history.triggered_value, history.message, false]
  );
  return result.rows[0];
};

export const acknowledgeAlert = async (
  historyId: number,
  acknowledgedBy: number
): Promise<AlertHistory | null> => {
  const result = await db.query(
    `UPDATE alert_history 
     SET acknowledged = true, acknowledged_by = $1, acknowledged_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [acknowledgedBy, historyId]
  );
  return result.rows[0] || null;
};

export const listAlertHistory = async (
  tenantId: number,
  ruleId?: number,
  acknowledged?: boolean,
  page: number = 1,
  pageSize: number = 20
) => {
  const conditions: string[] = ['ar.tenant_id = $1'];
  const params: any[] = [tenantId];
  let paramIndex = 2;

  if (ruleId) {
    conditions.push(`ah.rule_id = $${paramIndex}`);
    params.push(ruleId);
    paramIndex++;
  }

  if (acknowledged !== undefined) {
    conditions.push(`ah.acknowledged = $${paramIndex}`);
    params.push(acknowledged);
    paramIndex++;
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * pageSize;

  const result = await db.query(
    `SELECT ah.*, ar.name as rule_name 
     FROM alert_history ah
     JOIN alert_rules ar ON ah.rule_id = ar.id
     ${whereClause}
     ORDER BY ah.triggered_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    [...params, pageSize, offset]
  );

  const countResult = await db.query(
    `SELECT COUNT(*) 
     FROM alert_history ah
     JOIN alert_rules ar ON ah.rule_id = ar.id
     ${whereClause}`,
    params
  );

  return {
    items: result.rows,
    total: parseInt(countResult.rows[0].count),
    page,
    pageSize
  };
};

const sendWebhookNotification = async (url: string, payload: any) => {
  try {
    await axios.post(url, payload, { timeout: 5000 });
  } catch (error) {
    console.error('Failed to send webhook notification:', error);
  }
};

const sendEmailNotification = async (to: string, subject: string, body: string) => {
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      }
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'alerts@task-scheduler.local',
      to,
      subject,
      text: body
    });
  } catch (error) {
    console.error('Failed to send email notification:', error);
  }
};

export const evaluateAlertRules = async () => {
  const now = new Date();
  const rulesResult = await db.query(
    "SELECT * FROM alert_rules WHERE status = 'enabled'"
  );

  for (const rule of rulesResult.rows) {
    const periodStart = new Date(now.getTime() - rule.evaluation_period_seconds * 1000);

    switch (rule.type) {
      case 'failure_rate': {
        const result = await db.query(
          `SELECT 
            COUNT(*) as total,
            COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed
           FROM task_instances 
           WHERE tenant_id = $1 AND created_at >= $2`,
          [rule.tenant_id, periodStart]
        );

        const { total, failed } = result.rows[0];
        const failureRate = total > 0 ? (failed / total) * 100 : 0;

        if (failureRate >= rule.threshold) {
          await triggerAlert(rule, failureRate, `Failure rate ${failureRate.toFixed(1)}% exceeds threshold ${rule.threshold}%`);
        }
        break;
      }

      case 'latency': {
        const result = await db.query(
          `SELECT AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration
           FROM task_instances 
           WHERE tenant_id = $1 AND created_at >= $2 AND status = 'success'`,
          [rule.tenant_id, periodStart]
        );

        const avgDuration = parseFloat(result.rows[0].avg_duration || 0);

        if (avgDuration >= rule.threshold) {
          await triggerAlert(rule, avgDuration, `Average latency ${avgDuration.toFixed(2)}s exceeds threshold ${rule.threshold}s`);
        }
        break;
      }

      case 'worker_offline': {
        const result = await db.query(
          `SELECT COUNT(*) as online_count
           FROM workers 
           WHERE tenant_id = $1 AND status = 'online' AND last_heartbeat >= $2`,
          [rule.tenant_id, periodStart]
        );

        const onlineCount = parseInt(result.rows[0].online_count || 0);

        if (onlineCount < rule.threshold) {
          await triggerAlert(rule, onlineCount, `Worker online count ${onlineCount} below threshold ${rule.threshold}`);
        }
        break;
      }
    }
  }
};

const triggerAlert = async (rule: AlertRule, value: number, message: string) => {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentAlert = await db.query(
    `SELECT * FROM alert_history 
     WHERE rule_id = $1 AND triggered_at >= $2
     ORDER BY triggered_at DESC LIMIT 1`,
    [rule.id, oneHourAgo]
  );

  if (recentAlert.rows.length > 0) {
    return;
  }

  await createAlertHistory({
    rule_id: rule.id!,
    triggered_value: value,
    message,
    acknowledged: false
  });

  const payload = {
    rule_name: rule.name,
    rule_type: rule.type,
    threshold: rule.threshold,
    current_value: value,
    message,
    triggered_at: new Date().toISOString()
  };

  if (rule.notification_channel === 'webhook') {
    await sendWebhookNotification(rule.notification_address, payload);
  } else if (rule.notification_channel === 'email') {
    await sendEmailNotification(
      rule.notification_address,
      `Alert: ${rule.name}`,
      `${message}\n\nCurrent value: ${value}\nThreshold: ${rule.threshold}`
    );
  }
};

export const getDashboardStats = async (tenantId: number) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOf24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const todayResult = await db.query(
    `SELECT 
      COUNT(*) as total_executions,
      COUNT(CASE WHEN status = 'success' THEN 1 END) as success_count,
      COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_count,
      AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration
     FROM task_instances 
     WHERE tenant_id = $1 AND created_at >= $2`,
    [tenantId, startOfDay]
  );

  const trendResult = await db.query(
    `SELECT 
      DATE_TRUNC('hour', created_at) as hour,
      COUNT(*) as count,
      COUNT(CASE WHEN status = 'success' THEN 1 END) as success_count,
      COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_count
     FROM task_instances 
     WHERE tenant_id = $1 AND created_at >= $2
     GROUP BY hour
     ORDER BY hour`,
    [tenantId, startOf24h]
  );

  const topFailedResult = await db.query(
    `SELECT 
      t.id,
      t.name,
      COUNT(ti.id) as failed_count
     FROM task_instances ti
     JOIN tasks t ON ti.task_id = t.id
     WHERE ti.tenant_id = $1 AND ti.status = 'failed' AND ti.created_at >= $2
     GROUP BY t.id, t.name
     ORDER BY failed_count DESC
     LIMIT 10`,
    [tenantId, startOf24h]
  );

  const workerResult = await db.query(
    `SELECT 
      COUNT(*) as total_workers,
      COUNT(CASE WHEN status = 'online' THEN 1 END) as online_workers
     FROM workers 
     WHERE tenant_id = $1`,
    [tenantId]
  );

  return {
    today: {
      total_executions: parseInt(todayResult.rows[0].total_executions || 0),
      success_count: parseInt(todayResult.rows[0].success_count || 0),
      failed_count: parseInt(todayResult.rows[0].failed_count || 0),
      avg_duration: parseFloat(todayResult.rows[0].avg_duration || 0)
    },
    trend: trendResult.rows,
    top_failed: topFailedResult.rows,
    workers: {
      total: parseInt(workerResult.rows[0].total_workers || 0),
      online: parseInt(workerResult.rows[0].online_workers || 0)
    }
  };
};
