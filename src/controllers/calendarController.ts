import { Response } from 'express';
import {
  createBlackout,
  updateBlackout,
  deleteBlackout,
  getBlackoutById,
  listBlackouts,
  getCalendarEvents,
} from '../models/Calendar';
import { AuthRequest } from '../middleware/auth';
import logger from '../utils/logger';

export const createBlackoutHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { type, start_date, end_date, start_time, end_time, day_of_week, day_of_month, month, description } = req.body;

    if (!type) {
      return res.status(400).json({ code: 400, message: 'Blackout type is required', data: null });
    }

    const blackout = await createBlackout({
      tenant_id: tenantId,
      type,
      start_date: start_date ? new Date(start_date) : undefined,
      end_date: end_date ? new Date(end_date) : undefined,
      start_time,
      end_time,
      day_of_week,
      day_of_month,
      month,
      description
    });

    logger.info('Blackout created', { blackoutId: blackout.id, tenantId });
    res.json({ code: 0, message: 'success', data: blackout });
  } catch (error) {
    logger.error('Failed to create blackout', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const updateBlackoutHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const blackoutId = parseInt(req.params.id);

    if (isNaN(blackoutId)) {
      return res.status(400).json({ code: 400, message: 'Invalid blackout ID', data: null });
    }

    const updates: any = { ...req.body };
    if (updates.start_date) updates.start_date = new Date(updates.start_date);
    if (updates.end_date) updates.end_date = new Date(updates.end_date);

    const blackout = await updateBlackout(tenantId, blackoutId, updates);

    if (!blackout) {
      return res.status(404).json({ code: 404, message: 'Blackout not found', data: null });
    }

    logger.info('Blackout updated', { blackoutId, tenantId });
    res.json({ code: 0, message: 'success', data: blackout });
  } catch (error) {
    logger.error('Failed to update blackout', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const deleteBlackoutHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const blackoutId = parseInt(req.params.id);

    if (isNaN(blackoutId)) {
      return res.status(400).json({ code: 400, message: 'Invalid blackout ID', data: null });
    }

    const deleted = await deleteBlackout(tenantId, blackoutId);

    if (!deleted) {
      return res.status(404).json({ code: 404, message: 'Blackout not found', data: null });
    }

    logger.info('Blackout deleted', { blackoutId, tenantId });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to delete blackout', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getBlackoutHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const blackoutId = parseInt(req.params.id);

    if (isNaN(blackoutId)) {
      return res.status(400).json({ code: 400, message: 'Invalid blackout ID', data: null });
    }

    const blackout = await getBlackoutById(tenantId, blackoutId);

    if (!blackout) {
      return res.status(404).json({ code: 404, message: 'Blackout not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: blackout });
  } catch (error) {
    logger.error('Failed to get blackout', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listBlackoutsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const blackouts = await listBlackouts(tenantId);
    res.json({ code: 0, message: 'success', data: blackouts });
  } catch (error) {
    logger.error('Failed to list blackouts', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getCalendarEventsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { start_date, end_date } = req.query;

    const now = new Date();
    const startDate = start_date ? new Date(start_date as string) : new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = end_date ? new Date(end_date as string) : new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const events = await getCalendarEvents(tenantId, startDate, endDate);
    res.json({ code: 0, message: 'success', data: events });
  } catch (error) {
    logger.error('Failed to get calendar events', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
