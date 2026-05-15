import { Op } from 'sequelize';
import redisClient from '../config/redis';
import { Ticket, TicketActivity, TicketCategory, User, SlaPolicy } from '../models';

export const generateTicketNumber = async (): Promise<string> => {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const key = `ticket:seq:${dateStr}`;
  
  const seq = await redisClient.incr(key);
  await redisClient.expire(key, 86400);
  
  return `TK${dateStr}${String(seq).padStart(4, '0')}`;
};

export const STATUS_TRANSITIONS: Record<string, string[]> = {
  new: ['unassigned', 'in_progress', 'resolved'],
  unassigned: ['in_progress', 'resolved', 'closed'],
  in_progress: ['waiting_on_customer', 'resolved', 'closed'],
  waiting_on_customer: ['in_progress', 'resolved', 'closed'],
  resolved: ['in_progress', 'closed'],
  closed: [],
};

export const isValidStatusTransition = (from: string, to: string): boolean => {
  return STATUS_TRANSITIONS[from]?.includes(to) || false;
};

export const createTicket = async (ticketData: any, actorId?: string) => {
  const ticketNumber = await generateTicketNumber();
  
  const ticket = await Ticket.create({
    ...ticketData,
    ticketNumber,
    status: ticketData.status || 'new',
  });

  await TicketActivity.create({
    ticketId: ticket.id,
    activityType: 'created',
    actorId,
    description: '工单已创建',
  });

  return ticket;
};

export const updateTicketStatus = async (
  ticketId: string,
  newStatus: string,
  actorId: string
) => {
  const ticket = await Ticket.findByPk(ticketId);
  if (!ticket) {
    throw new Error('工单不存在');
  }

  if (!isValidStatusTransition(ticket.status, newStatus)) {
    throw new Error(`无效的状态转换: ${ticket.status} -> ${newStatus}`);
  }

  const oldStatus = ticket.status;
  ticket.status = newStatus;
  await ticket.save();

  await TicketActivity.create({
    ticketId: ticket.id,
    activityType: 'status_changed',
    actorId,
    oldValue: oldStatus,
    newValue: newStatus,
    description: `状态从 ${oldStatus} 变更为 ${newStatus}`,
  });

  return ticket;
};

export const assignTicket = async (
  ticketId: string,
  assigneeId: string,
  actorId: string
) => {
  const ticket = await Ticket.findByPk(ticketId);
  if (!ticket) {
    throw new Error('工单不存在');
  }

  const assignee = await User.findByPk(assigneeId);
  if (!assignee) {
    throw new Error('处理人不存在');
  }

  const oldAssigneeId = ticket.assigneeId;
  ticket.assigneeId = assigneeId;
  
  if (ticket.status === 'new' || ticket.status === 'unassigned') {
    ticket.status = 'in_progress';
  }
  
  await ticket.save();

  await TicketActivity.create({
    ticketId: ticket.id,
    activityType: 'assigned',
    actorId,
    oldValue: oldAssigneeId,
    newValue: assigneeId,
    description: `工单分配给 ${assignee.fullName}`,
  });

  return ticket;
};

export const getTickets = async (filters: any, page: number = 1, pageSize: number = 20) => {
  const where: any = {};

  if (filters.status) {
    where.status = filters.status;
  }
  if (filters.priority) {
    where.priority = filters.priority;
  }
  if (filters.categoryId) {
    where.categoryId = filters.categoryId;
  }
  if (filters.sourceChannel) {
    where.sourceChannel = filters.sourceChannel;
  }
  if (filters.assigneeId) {
    where.assigneeId = filters.assigneeId;
  }
  if (filters.startDate && filters.endDate) {
    where.createdAt = {
      [Op.between]: [new Date(filters.startDate), new Date(filters.endDate)],
    };
  }
  if (filters.search) {
    where[Op.or] = [
      { title: { [Op.iLike]: `%${filters.search}%` } },
      { description: { [Op.iLike]: `%${filters.search}%` } },
    ];
  }

  const { count, rows } = await Ticket.findAndCountAll({
    where,
    include: [
      { model: User, as: 'assignee', attributes: ['id', 'fullName', 'email'] },
      { model: TicketCategory, as: 'category', attributes: ['id', 'name'] },
    ],
    order: [['createdAt', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });

  return {
    tickets: rows,
    total: count,
    page,
    pageSize,
    totalPages: Math.ceil(count / pageSize),
  };
};

export const getTicketById = async (ticketId: string) => {
  const ticket = await Ticket.findByPk(ticketId, {
    include: [
      { model: User, as: 'assignee', attributes: ['id', 'fullName', 'email'] },
      { model: TicketCategory, as: 'category', attributes: ['id', 'name'] },
      {
        model: TicketActivity,
        as: 'activities',
        include: [{ model: User, as: 'actor', attributes: ['id', 'fullName'] }],
        order: [['createdAt', 'DESC']],
      },
    ],
  });

  return ticket;
};

export const addReply = async (
  ticketId: string,
  content: string,
  actorId: string,
  isInternal: boolean = false
) => {
  const ticket = await Ticket.findByPk(ticketId);
  if (!ticket) {
    throw new Error('工单不存在');
  }

  if (!ticket.firstResponseTime && !isInternal) {
    ticket.firstResponseTime = new Date();
    await ticket.save();
  }

  const activity = await TicketActivity.create({
    ticketId,
    activityType: isInternal ? 'note_added' : 'reply_added',
    actorId,
    description: content,
    metadata: { isInternal },
  });

  return activity;
};
