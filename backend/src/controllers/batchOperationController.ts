import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Ticket, BatchOperationLog, TicketActivity } from '../models';
import sequelize from '../config/database';
import { Op } from 'sequelize';

export const executeBatchOperation = async (req: AuthRequest, res: Response) => {
    const t = await sequelize.transaction();

    try {
        const { ticketIds, operation, params } = req.body;
        const executedBy = req.user!.id;

        let successCount = 0;
        let failedCount = 0;
        const errors: Array<{ ticketId: string; error: string }> = [];

        for (const ticketId of ticketIds) {
            try {
                const ticket = await Ticket.findByPk(ticketId, { transaction: t });

                if (!ticket) {
                    failedCount++;
                    errors.push({ ticketId, error: '工单不存在' });
                    continue;
                }

                switch (operation) {
                    case 'update_status':
                        ticket.status = params.status;
                        await ticket.save({ transaction: t });
                        await TicketActivity.create(
                            {
                                ticketId,
                                activityType: 'status_changed',
                                actorId: executedBy,
                                oldValue: ticket.status,
                                newValue: params.status,
                                description: `批量更新状态为 ${params.status}`,
                            },
                            { transaction: t }
                        );
                        break;

                    case 'assign':
                        ticket.assigneeId = params.assigneeId;
                        ticket.status = 'in_progress';
                        await ticket.save({ transaction: t });
                        await TicketActivity.create(
                            {
                                ticketId,
                                activityType: 'assigned',
                                actorId: executedBy,
                                newValue: params.assigneeId,
                                description: '批量分配工单',
                            },
                            { transaction: t }
                        );
                        break;

                    case 'update_priority':
                        ticket.priority = params.priority;
                        await ticket.save({ transaction: t });
                        await TicketActivity.create(
                            {
                                ticketId,
                                activityType: 'priority_changed',
                                actorId: executedBy,
                                oldValue: ticket.priority,
                                newValue: params.priority,
                                description: `批量更新优先级为 ${params.priority}`,
                            },
                            { transaction: t }
                        );
                        break;

                    case 'add_tags':
                        ticket.tags = [...new Set([...ticket.tags, ...params.tags])] as any;
                        await ticket.save({ transaction: t });
                        await TicketActivity.create(
                            {
                                ticketId,
                                activityType: 'tag_added',
                                actorId: executedBy,
                                description: `批量添加标签: ${params.tags.join(', ')}`,
                            },
                            { transaction: t }
                        );
                        break;

                    case 'add_note':
                        await TicketActivity.create(
                            {
                                ticketId,
                                activityType: 'note_added',
                                actorId: executedBy,
                                description: params.note,
                            },
                            { transaction: t }
                        );
                        break;

                    default:
                        throw new Error(`不支持的操作类型: ${operation}`);
                }

                successCount++;
            } catch (error: any) {
                failedCount++;
                errors.push({ ticketId, error: error.message });
            t.rollback();
        }

        if (failedCount === 0) {
            await t.commit();
        } else {
            await t.rollback();
        }

        await BatchOperationLog.create({
            operationType: operation,
            ticketIds: ticketIds as any,
            params,
            totalCount: ticketIds.length,
            successCount: successCount,
            failedCount: failedCount,
            executedBy,
        });

        res.json({
            code: 0,
            data: {
                totalCount: ticketIds.length,
                successCount,
                failedCount,
            },
            message: '批量操作完成',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const getBatchOperationLogs = async (req: AuthRequest, res: Response) => {
    try {
        const { page = 1, pageSize = 20, operationType } = req.query;
        const where: any = {};
        if (operationType) where.operationType = operationType;

        const { count, rows } = await BatchOperationLog.findAndCountAll({
            where,
            order: [['executedAt', 'DESC']],
            limit: Number(pageSize),
            offset: (Number(page) - 1) * Number(pageSize),
            include: [{ model: require('../models').User, as: 'executor', attributes: ['id', 'fullName'] }],
        });

        res.json({
            code: 0,
            data: {
                logs: rows,
                total: count,
                page: Number(page),
                pageSize: Number(pageSize),
            },
            message: 'success',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const exportTickets = async (req: AuthRequest, res: Response) => {
    try {
        const { ticketIds } = req.body;

        const tickets = await Ticket.findAll({
            where: { id: { [Op.in]: ticketIds } },
            include: [
                { model: require('../models').User, as: 'assignee', attributes: ['fullName'] },
                { model: require('../models').TicketCategory, as: 'category', attributes: ['name'] },
            ],
        });

        const csvContent = this.generateCSV(tickets);

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=tickets_${Date.now()}.csv`);
        res.send('\uFEFF' + csvContent);
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

function generateCSV(tickets: any[]): string {
    const headers = [
        '工单号',
        '标题',
        '客户姓名',
        '客户邮箱',
        '优先级',
        '状态',
        '分类',
        '处理人',
        '创建时间',
        '质量评分',
    ];

    const rows = tickets.map((ticket) => [
        ticket.ticketNumber,
        `"${ticket.title.replace(/"/g, '""')}"`,
        ticket.customerName || '',
        ticket.customerEmail || '',
        ticket.priority,
        ticket.status,
        ticket.category?.name || '',
        ticket.assignee?.fullName || '',
        ticket.createdAt,
        ticket.qualityScore || 0,
    ]);

    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}
