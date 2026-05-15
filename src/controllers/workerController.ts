import { Request, Response } from 'express';
import { registerWorker, heartbeat } from '../models/Worker';
import logger from '../utils/logger';

export const registerWorkerHandler = async (req: Request, res: Response) => {
  try {
    const { name, hostname, ip_address, port, tags, max_parallel } = req.body;

    if (!name || !hostname || !ip_address || !port) {
      return res.status(400).json({ code: 400, message: 'Missing required fields', data: null });
    }

    const worker = await registerWorker({
      name,
      hostname,
      ip_address,
      port,
      tags: tags || [],
      max_parallel: max_parallel || 5,
    });

    logger.info('Worker registered', { workerId: worker.id });
    res.json({ code: 0, message: 'success', data: worker });
  } catch (error) {
    logger.error('Failed to register worker', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const heartbeatHandler = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ code: 400, message: 'Invalid worker ID', data: null });
    }

    const { current_running } = req.body;
    const worker = await heartbeat(id, current_running || 0);

    if (!worker) {
      return res.status(404).json({ code: 404, message: 'Worker not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: { status: 'ok' } });
  } catch (error) {
    logger.error('Failed to process heartbeat', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
