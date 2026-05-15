import { db } from '../config';

export interface Worker {
  id?: number;
  name: string;
  hostname: string;
  ip_address: string;
  port: number;
  tags: string[];
  max_parallel: number;
  current_running: number;
  status: 'online' | 'offline';
  last_heartbeat: Date;
  registered_at?: Date;
}

export const registerWorker = async (worker: Omit<Worker, 'id' | 'current_running' | 'status' | 'last_heartbeat' | 'registered_at'>): Promise<Worker> => {
  const result = await db.query(
    `INSERT INTO workers (name, hostname, ip_address, port, tags, max_parallel, 
                          current_running, status, last_heartbeat, registered_at)
     VALUES ($1, $2, $3, $4, $5, $6, 0, 'online', NOW(), NOW())
     RETURNING *`,
    [
      worker.name,
      worker.hostname,
      worker.ip_address,
      worker.port,
      JSON.stringify(worker.tags),
      worker.max_parallel
    ]
  );
  return result.rows[0];
};

export const heartbeat = async (id: number, currentRunning: number): Promise<Worker | null> => {
  const result = await db.query(
    `UPDATE workers 
     SET last_heartbeat = NOW(), current_running = $1, status = 'online'
     WHERE id = $2
     RETURNING *`,
    [currentRunning, id]
  );
  return result.rows[0] || null;
};

export const getAvailableWorkers = async (): Promise<Worker[]> => {
  const result = await db.query(
    `SELECT * FROM workers 
     WHERE status = 'online' 
       AND current_running < max_parallel 
       AND last_heartbeat > NOW() - INTERVAL '15 seconds'
     ORDER BY current_running ASC`
  );
  return result.rows;
};

export const markWorkerOffline = async (id: number): Promise<void> => {
  await db.query(
    `UPDATE workers SET status = 'offline' WHERE id = $1`,
    [id]
  );
};

export const getWorkerById = async (id: number): Promise<Worker | null> => {
  const result = await db.query('SELECT * FROM workers WHERE id = $1', [id]);
  return result.rows[0] || null;
};
