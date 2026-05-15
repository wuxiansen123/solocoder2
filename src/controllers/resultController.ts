import { Request, Response } from 'express';
import RetryService from '../services/RetryService';
import logger from '../utils/logger';

export const reportTaskResult = async (req: Request, res: Response) => {
  try {
    const { instance_id, status, output, error } = req.body;

    if (!instance_id || !status) {
      return res.status(400).json({ code: 400, message: 'instance_id and status are required', data: null });
    }

    await RetryService.reportTaskResult(instance_id, status, output, error);

    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to report task result', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
