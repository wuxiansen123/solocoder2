import { db } from '../config';

export interface CalendarBlackout {
  id?: number;
  tenant_id: number;
  type: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'once';
  start_date?: Date;
  end_date?: Date;
  start_time?: string;
  end_time?: string;
  day_of_week?: number;
  day_of_month?: number;
  month?: number;
  description?: string;
  created_at?: Date;
}

export const createBlackout = async (blackout: Omit<CalendarBlackout, 'id' | 'created_at'>): Promise<CalendarBlackout> => {
  const result = await db.query(
    `INSERT INTO task_calendar 
     (tenant_id, type, start_date, end_date, start_time, end_time, day_of_week, day_of_month, month, description, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
     RETURNING *`,
    [
      blackout.tenant_id,
      blackout.type,
      blackout.start_date,
      blackout.end_date,
      blackout.start_time,
      blackout.end_time,
      blackout.day_of_week,
      blackout.day_of_month,
      blackout.month,
      blackout.description
    ]
  );
  return result.rows[0];
};

export const updateBlackout = async (
  tenantId: number,
  blackoutId: number,
  updates: Partial<CalendarBlackout>
): Promise<CalendarBlackout | null> => {
  const setClauses: string[] = [];
  const params: any[] = [];
  let paramIndex = 1;

  if (updates.type) {
    setClauses.push(`type = $${paramIndex}`);
    params.push(updates.type);
    paramIndex++;
  }
  if (updates.start_date !== undefined) {
    setClauses.push(`start_date = $${paramIndex}`);
    params.push(updates.start_date);
    paramIndex++;
  }
  if (updates.end_date !== undefined) {
    setClauses.push(`end_date = $${paramIndex}`);
    params.push(updates.end_date);
    paramIndex++;
  }
  if (updates.start_time) {
    setClauses.push(`start_time = $${paramIndex}`);
    params.push(updates.start_time);
    paramIndex++;
  }
  if (updates.end_time) {
    setClauses.push(`end_time = $${paramIndex}`);
    params.push(updates.end_time);
    paramIndex++;
  }
  if (updates.day_of_week !== undefined) {
    setClauses.push(`day_of_week = $${paramIndex}`);
    params.push(updates.day_of_week);
    paramIndex++;
  }
  if (updates.day_of_month !== undefined) {
    setClauses.push(`day_of_month = $${paramIndex}`);
    params.push(updates.day_of_month);
    paramIndex++;
  }
  if (updates.month !== undefined) {
    setClauses.push(`month = $${paramIndex}`);
    params.push(updates.month);
    paramIndex++;
  }
  if (updates.description !== undefined) {
    setClauses.push(`description = $${paramIndex}`);
    params.push(updates.description);
    paramIndex++;
  }

  if (setClauses.length === 0) {
    return getBlackoutById(tenantId, blackoutId);
  }

  params.push(blackoutId);
  params.push(tenantId);

  const result = await db.query(
    `UPDATE task_calendar SET ${setClauses.join(', ')} WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1} RETURNING *`,
    params
  );
  return result.rows[0] || null;
};

export const deleteBlackout = async (tenantId: number, blackoutId: number): Promise<boolean> => {
  const result = await db.query(
    'DELETE FROM task_calendar WHERE id = $1 AND tenant_id = $2',
    [blackoutId, tenantId]
  );
  return result.rowCount > 0;
};

export const getBlackoutById = async (tenantId: number, blackoutId: number): Promise<CalendarBlackout | null> => {
  const result = await db.query(
    'SELECT * FROM task_calendar WHERE id = $1 AND tenant_id = $2',
    [blackoutId, tenantId]
  );
  return result.rows[0] || null;
};

export const listBlackouts = async (tenantId: number): Promise<CalendarBlackout[]> => {
  const result = await db.query(
    'SELECT * FROM task_calendar WHERE tenant_id = $1 ORDER BY created_at DESC',
    [tenantId]
  );
  return result.rows;
};

export const isInBlackoutPeriod = async (tenantId: number, time: Date): Promise<boolean> => {
  const blackouts = await listBlackouts(tenantId);
  const dayOfWeek = time.getDay();
  const dayOfMonth = time.getDate();
  const month = time.getMonth() + 1;
  const timeStr = `${time.getHours().toString().padStart(2, '0')}:${
                  time.getMinutes().toString().padStart(2, '0')}`;

  for (const blackout of blackouts) {
    switch (blackout.type) {
      case 'once':
        if (blackout.start_date && blackout.end_date) {
          const date = new Date(time.getFullYear(), time.getMonth(), time.getDate());
          const start = new Date(blackout.start_date);
          const end = new Date(blackout.end_date);
          if (date >= start && date <= end) {
            if (blackout.start_time && blackout.end_time) {
              if (timeStr >= blackout.start_time && timeStr <= blackout.end_time) {
                return true;
              }
            } else {
              return true;
            }
          }
        }
        break;

      case 'daily':
        if (blackout.start_time && blackout.end_time) {
          if (timeStr >= blackout.start_time && timeStr <= blackout.end_time) {
            return true;
          }
        }
        break;

      case 'weekly':
        if (blackout.day_of_week === dayOfWeek) {
          if (blackout.start_time && blackout.end_time) {
            if (timeStr >= blackout.start_time && timeStr <= blackout.end_time) {
              return true;
            }
          } else {
            return true;
          }
        }
        break;

      case 'monthly':
        if (blackout.day_of_month === dayOfMonth) {
          if (blackout.start_time && blackout.end_time) {
            if (timeStr >= blackout.start_time && timeStr <= blackout.end_time) {
              return true;
            }
          } else {
            return true;
          }
        }
        break;

      case 'yearly':
        if (blackout.month === month && blackout.day_of_month === dayOfMonth) {
          if (blackout.start_time && blackout.end_time) {
            if (timeStr >= blackout.start_time && timeStr <= blackout.end_time) {
              return true;
            }
          } else {
            return true;
          }
        }
        break;
    }
  }

  return false;
};

export const getCalendarEvents = async (
  tenantId: number,
  startDate: Date,
  endDate: Date
) => {
  const taskResult = await db.query(
    `SELECT 
      t.id,
      t.name,
      t.type,
      t.cron_expression,
      t.interval_seconds,
      t.delay_seconds,
      ti.id as instance_id,
      ti.status,
      ti.started_at,
      ti.completed_at
     FROM tasks t
     LEFT JOIN task_instances ti ON t.id = ti.task_id
     WHERE t.tenant_id = $1 
       AND (ti.created_at >= $2 OR ti.created_at <= $3 OR ti.created_at IS NULL)
     ORDER BY ti.created_at DESC`,
    [tenantId, startDate, endDate]
  );

  const blackouts = await listBlackouts(tenantId);

  return {
    tasks: taskResult.rows,
    blackouts
  };
};
