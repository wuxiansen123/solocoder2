import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Op, fn, col, literal } from 'sequelize';
import { Ticket, TicketActivity, User } from '../models';

export const getDashboardStats = async (_req: AuthRequest, res: Response) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayTickets = await Ticket.count({
      where: { createdAt: { [Op.gte]: todayStart } },
    });

    const pendingTickets = await Ticket.count({
      where: { status: { [Op.in]: ['new', 'unassigned', 'in_progress'] } },
    });

    const avgFirstResponseTime = await Ticket.findOne({
      attributes: [[fn('AVG', literal(`EXTRACT(EPOCH FROM first_response_time - created_at) / 60`)), 'avgMinutes']],
      where: {
        firstResponseTime: { [Op.not]: null },
        createdAt: { [Op.gte]: todayStart },
      },
      raw: true,
    }) as any;

    const avgResolutionTime = await Ticket.findOne({
      attributes: [[fn('AVG', literal(`EXTRACT(EPOCH FROM resolution_time - created_at) / 60`)), 'avgMinutes']],
      where: {
        resolutionTime: { [Op.not]: null },
        createdAt: { [Op.gte]: todayStart },
      },
      raw: true,
    }) as any;

    const slaCompliance = await Ticket.count({
      where: {
        slaStatus: 'within',
        status: { [Op.notIn]: ['new', 'unassigned'] },
      },
    });

    const totalSlaTickets = await Ticket.count({
      where: { status: { [Op.notIn]: ['new', 'unassigned'] } },
    });

    const satisfactionScores = await Ticket.findAll({
      attributes: [[fn('AVG', col('satisfactionScore')), 'avgScore']],
      where: { satisfactionScore: { [Op.not]: null } },
      raw: true,
    }) as any;

    res.json({
      code: 0,
      data: {
        todayTickets,
        pendingTickets,
        avgFirstResponseTime: Math.round(avgFirstResponseTime?.avgMinutes || 0),
        avgResolutionTime: Math.round(avgResolutionTime?.avgMinutes || 0),
        slaComplianceRate: totalSlaTickets > 0 ? Math.round((slaCompliance / totalSlaTickets) * 100) : 100,
        avgSatisfactionScore: Math.round((satisfactionScores[0]?.avgScore || 0) * 10) / 10,
      },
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

export const getTicketTrend = async (req: AuthRequest, res: Response) => {
  try {
    const { days = 30 } = req.query;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));

    const dailyData = await Ticket.findAll({
      attributes: [
        [fn('DATE', col('createdAt')), 'date'],
        [fn('COUNT', col('id')), 'created'],
      ],
      where: { createdAt: { [Op.between]: [startDate, endDate] } },
      group: [fn('DATE', col('createdAt'))],
      order: [[fn('DATE', col('createdAt')), 'ASC']],
      raw: true,
    });

    const resolvedData = await Ticket.findAll({
      attributes: [
        [fn('DATE', col('resolutionTime')), 'date'],
        [fn('COUNT', col('id')), 'resolved'],
      ],
      where: { resolutionTime: { [Op.between]: [startDate, endDate] } },
      group: [fn('DATE', col('resolutionTime'))],
      raw: true,
    });

    const trend: any[] = [];
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const createdRow = dailyData.find((r: any) => r.date === dateStr);
      const resolvedRow = resolvedData.find((r: any) => r.date === dateStr);
      
      trend.push({
        date: dateStr,
        created: Number(createdRow?.created || 0),
        resolved: Number(resolvedRow?.resolved || 0),
      });
    }

    res.json({
      code: 0,
      data: trend,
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

export const getAgentPerformance = async (req: AuthRequest, res: Response) => {
  try {
    const { startDate, endDate } = req.query;

    const where: any = {};
    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [new Date(startDate as string), new Date(endDate as string)],
      };
    }

    const agents = await User.findAll({
      attributes: ['id', 'fullName', 'email'],
      where: { role: { [Op.in]: ['agent', 'supervisor'] } },
      include: [
        {
          model: Ticket,
          as: 'assignee',
          where,
          required: false,
          attributes: [],
          include: [
            {
              model: TicketActivity,
              as: 'activities',
              attributes: [],
            },
          ],
        },
      ],
    });

    const performance = await Promise.all(
      agents.map(async (agent) => {
        const ticketCount = await Ticket.count({
          where: { assigneeId: agent.id, ...where },
        });

        const avgResponseTime = await Ticket.findOne({
          attributes: [[fn('AVG', literal(`EXTRACT(EPOCH FROM first_response_time - created_at) / 60`)), 'avg']],
          where: { assigneeId: agent.id, firstResponseTime: { [Op.not]: null }, ...where },
          raw: true,
        }) as any;

        const avgResolution = await Ticket.findOne({
          attributes: [[fn('AVG', literal(`EXTRACT(EPOCH FROM resolution_time - created_at) / 60`)), 'avg']],
          where: { assigneeId: agent.id, resolutionTime: { [Op.not]: null }, ...where },
          raw: true,
        }) as any;

        const avgSatisfaction = await Ticket.findOne({
          attributes: [[fn('AVG', col('satisfactionScore')), 'avg']],
          where: { assigneeId: agent.id, satisfactionScore: { [Op.not]: null }, ...where },
          raw: true,
        }) as any;

        return {
          agentId: agent.id,
          agentName: agent.fullName,
          ticketsHandled: ticketCount,
          avgFirstResponseTime: Math.round(avgResponseTime?.avg || 0),
          avgResolutionTime: Math.round(avgResolution?.avg || 0),
          avgSatisfactionScore: Math.round((avgSatisfaction?.avg || 0) * 10) / 10,
        };
      })
    );

    res.json({
      code: 0,
      data: performance,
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
