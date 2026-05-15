import express from 'express';
import axios from 'axios';

export interface TaskHandler {
  (params: any): Promise<any>;
}

export interface WorkerOptions {
  name: string;
  hostname: string;
  port: number;
  schedulerUrl: string;
  tags?: string[];
  maxParallel?: number;
}

export function createWorker(handlerRegistry: Record<string, TaskHandler>, options: WorkerOptions) {
  const app = express();
  app.use(express.json());

  let workerId: number | null = null;
  let runningTasks = 0;
  const maxParallel = options.maxParallel || 5;

  app.post('/api/worker/execute', async (req, res) => {
    const { instance_id, handler_key, params, trace_id } = req.body;

    if (runningTasks >= maxParallel) {
      return res.status(429).json({ error: 'Too many tasks running' });
    }

    const handler = handlerRegistry[handler_key];
    if (!handler) {
      return res.status(404).json({ error: `Handler ${handler_key} not found` });
    }

    runningTasks++;

    try {
      await axios.post(`${options.schedulerUrl}/api/logs/report`, {
        instance_id,
        trace_id,
        content: `Task started with handler: ${handler_key}`,
        status: 'running'
      });

      const result = await handler(params);

      await axios.post(`${options.schedulerUrl}/api/result`, {
        instance_id,
        status: 'success',
        output: JSON.stringify(result)
      });

      await axios.post(`${options.schedulerUrl}/api/logs/report`, {
        instance_id,
        trace_id,
        content: `Task completed successfully`,
        status: 'success'
      });

      res.json({ status: 'success', result });
    } catch (error: any) {
      await axios.post(`${options.schedulerUrl}/api/result`, {
        instance_id,
        status: 'failed',
        error: error.message
      });

      await axios.post(`${options.schedulerUrl}/api/logs/report`, {
        instance_id,
        trace_id,
        content: `Task failed: ${error.message}`,
        status: 'failed'
      });

      res.status(500).json({ status: 'failed', error: error.message });
    } finally {
      runningTasks--;
    }
  });

  async function register() {
    try {
      const response = await axios.post(`${options.schedulerUrl}/api/workers/register`, {
        name: options.name,
        hostname: options.hostname,
        ip_address: options.hostname,
        port: options.port,
        tags: options.tags || [],
        max_parallel: maxParallel
      });

      workerId = response.data.data.id;
      console.log(`Worker registered with ID: ${workerId}`);
    } catch (error) {
      console.error('Failed to register worker, retrying...', error);
      setTimeout(register, 5000);
    }
  }

  async function heartbeat() {
    if (!workerId) return;

    try {
      await axios.post(`${options.schedulerUrl}/api/workers/${workerId}/heartbeat`, {
        current_running: runningTasks
      });
    } catch (error) {
      console.error('Heartbeat failed, re-registering...', error);
      await register();
    }
  }

  function start() {
    app.listen(options.port, () => {
      console.log(`Worker ${options.name} listening on port ${options.port}`);
      register();
      setInterval(heartbeat, 5000);
    });
  }

  return { app, start, register, heartbeat };
}
