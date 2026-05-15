import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import {
  createTicket,
  getTickets,
  getTicketById,
  updateTicketStatus,
  assignTicket,
  addReply,
} from '../services/ticketService';

export const createTicketHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ticket = await createTicket(req.body, req.user?.id);
    const fullTicket = await getTicketById(ticket.id);
    
    res.status(201).json({
      code: 0,
      data: fullTicket,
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

export const getTicketsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const {
      status,
      priority,
      categoryId,
      sourceChannel,
      assigneeId,
      startDate,
      endDate,
      search,
      page = 1,
      pageSize = 20,
    } = req.query;

    const result = await getTickets(
      {
        status,
        priority,
        categoryId,
        sourceChannel,
        assigneeId,
        startDate,
        endDate,
        search,
      },
      Number(page),
      Number(pageSize)
    );

    res.json({
      code: 0,
      data: result,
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

export const getTicketHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const ticket = await getTicketById(id);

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

export const updateTicketStatusHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const ticket = await updateTicketStatus(id, status, req.user!.id);
    const fullTicket = await getTicketById(ticket.id);

    res.json({
      code: 0,
      data: fullTicket,
      message: '状态更新成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const assignTicketHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { assigneeId } = req.body;

    const ticket = await assignTicket(id, assigneeId, req.user!.id);
    const fullTicket = await getTicketById(ticket.id);

    res.json({
      code: 0,
      data: fullTicket,
      message: '工单分配成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const addReplyHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { content, isInternal = false } = req.body;

    const activity = await addReply(id, content, req.user!.id, isInternal);

    res.json({
      code: 0,
      data: activity,
      message: isInternal ? '备注添加成功' : '回复添加成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};
