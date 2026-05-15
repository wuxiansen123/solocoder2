import { Request, Response } from 'express';
import { createTicket } from '../services/ticketService';

export const createExternalTicket = async (req: Request, res: Response) => {
  try {
    const {
      title,
      description,
      customerName,
      customerEmail,
      customerPhone,
      priority = 'medium',
      sourceChannel = 'api',
    } = req.body;

    if (!title || !customerEmail) {
      return res.status(400).json({
        code: 400,
        data: null,
        message: '标题和客户邮箱是必填项',
      });
    }

    const ticket = await createTicket({
      title,
      description,
      customerName,
      customerEmail,
      customerPhone,
      priority,
      sourceChannel,
      status: 'unassigned',
    });

    res.status(201).json({
      code: 0,
      data: {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
      },
      message: '工单创建成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const getExternalTicketStatus = async (req: Request, res: Response) => {
  try {
    const { ticketNumber } = req.params;

    const ticket = await (await import('../models')).Ticket.findOne({
      where: { ticketNumber },
      attributes: ['ticketNumber', 'status', 'priority', 'createdAt', 'resolutionTime'],
    });

    if (!ticket) {
      return res.status(404).json({
        code: 404,
        data: null,
        message: '工单不存在',
      });
    }

    res.json({
      code: 0,
      data: ticket,
      message: 'success',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};
