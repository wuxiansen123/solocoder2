import { Op, fn, col, literal } from 'sequelize';
import { Ticket, SlaPolicy, TicketActivity } from '../models';
import sequelize from '../config/database';

export class QualityAssessmentService {
    async assessTicket(ticketId: string): Promise<{ qualityScore: number; details: Record<string, boolean> }> {
        const ticket = await Ticket.findByPk(ticketId, {
            include: [
                {
                    model: TicketActivity,
                    as: 'activities',
                    where: { activityType: 'reply_added' },
                    required: false,
                },
            ],
        });

        if (!ticket) {
            throw new Error('Ticket not found');
        }

        const details: Record<string, boolean> = {
            responseSpeed: false,
            resolutionEfficiency: false,
            replyQuality: false,
            satisfaction: false,
        };

        if (ticket.firstResponseTime) {
            const slaPolicy = await SlaPolicy.findOne({
                where: { priority: ticket.priority, isActive: true },
            });

            if (slaPolicy) {
                const responseMinutes =
                    (new Date(ticket.firstResponseTime).getTime() -
                        new Date(ticket.createdAt).getTime()) /
                    (1000 * 60);
                details.responseSpeed = responseMinutes <= slaPolicy.firstResponseMinutes;
            } else {
                details.responseSpeed = true;
            }
        }

        if (ticket.resolutionTime) {
            const categoryAvg = await this.getCategoryAverageResolutionTime(ticket.categoryId);
            const resolutionMinutes =
                (new Date(ticket.resolutionTime).getTime() -
                    new Date(ticket.createdAt).getTime()) /
                (1000 * 60);
            details.resolutionEfficiency = resolutionMinutes <= categoryAvg;
        }

        const replies = ticket.activities?.filter((a) => a.activityType === 'reply_added') || [];
        if (replies.length > 0) {
            const lastReply = replies[replies.length - 1];
            const replyLength = lastReply.description?.length || 0;
            details.replyQuality = replyLength >= 50;
        }

        if (ticket.satisfactionScore !== null && ticket.satisfactionScore !== undefined) {
            details.satisfaction = ticket.satisfactionScore >= 4;
        }

        const qualityScore = Object.values(details).filter(Boolean).length;

        ticket.qualityScore = qualityScore;
        await ticket.save();

        return { qualityScore, details };
    }

    private async getCategoryAverageResolutionTime(categoryId?: string): Promise<number> {
        const whereClause: any = {
            resolutionTime: { [Op.not]: null },
        };
        if (categoryId) {
            whereClause.categoryId = categoryId;
        }

        const result = await Ticket.findOne({
            where: whereClause,
            attributes: [
                [
                    fn(
                        'AVG',
                        literal(
                            `EXTRACT(EPOCH FROM resolution_time - created_at) / 60`
                        )
                    ),
                    'avgMinutes',
                ],
            ],
            raw: true,
        }) as any;

        return result?.avgMinutes ? Number(result.avgMinutes) : 1440;
    }

    async getAgentPerformanceReport(startDate?: Date, endDate?: Date, agentId?: string) {
        const whereClause: any = {
            assigneeId: { [Op.not]: null },
        };

        if (startDate && endDate) {
            whereClause.createdAt = { [Op.between]: [startDate, endDate] };
        }

        if (agentId) {
            whereClause.assigneeId = agentId;
        }

        const tickets = await Ticket.findAll({
            where: whereClause,
            attributes: [
                'assigneeId',
                [fn('COUNT', col('id')), 'ticketCount'],
                [fn('AVG', col('qualityScore')), 'avgQualityScore'],
            ],
            group: ['assigneeId'],
            include: [
                {
                    model: sequelize.model('users'),
                    as: 'assignee',
                    attributes: ['id', 'fullName', 'email'],
                },
            ],
            raw: true,
        });

        const qualityDetails = await Promise.all(
            tickets.map(async (ticket: any) => {
                const agentTickets = await Ticket.findAll({
                    where: { assigneeId: ticket.assigneeId, ...whereClause },
                    attributes: [
                        'qualityScore',
                        'firstResponseTime',
                        'resolutionTime',
                        'satisfactionScore',
                        'categoryId',
                    ],
                });

                let responseSpeedCount = 0;
                let resolutionEfficiencyCount = 0;
                let satisfactionCount = 0;

                for (const t of agentTickets) {
                    if (t.firstResponseTime) {
                        const slaPolicy = await SlaPolicy.findOne({
                            where: { priority: t.priority, isActive: true },
                        });
                        if (slaPolicy) {
                            const responseMinutes =
                                (new Date(t.firstResponseTime).getTime() -
                                    new Date(t.createdAt).getTime()) /
                                (1000 * 60);
                            if (responseMinutes <= slaPolicy.firstResponseMinutes) {
                                responseSpeedCount++;
                            }
                        }
                    }

                    if (t.resolutionTime) {
                        resolutionEfficiencyCount++;
                    }

                    if (t.satisfactionScore !== null && t.satisfactionScore !== undefined) {
                        satisfactionCount++;
                    }
                }

                return {
                    agentId: ticket.assigneeId,
                    agentName: ticket['assignee.fullName'],
                    agentEmail: ticket['assignee.email'],
                    ticketCount: Number(ticket.ticketCount),
                    avgQualityScore: ticket.avgQualityScore ? Number(ticket.avgQualityScore) : 0,
                    responseSpeedRate:
                        agentTickets.length > 0
                            ? Math.round((responseSpeedCount / agentTickets.length) * 100)
                            : 0,
                    resolutionEfficiencyRate:
                        agentTickets.length > 0
                            ? Math.round((resolutionEfficiencyCount / agentTickets.length) * 100)
                            : 0,
                    satisfactionRate:
                        satisfactionCount > 0
                            ? Math.round(
                                  (agentTickets.filter(
                                      (t) => (t.satisfactionScore || 0) >= 4
                                  ).length /
                                      satisfactionCount) *
                                      100
                              )
                            : 0,
                };
            })
        );

        return qualityDetails;
    }
}

export const qualityAssessmentService = new QualityAssessmentService();
