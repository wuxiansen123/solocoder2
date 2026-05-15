import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { AutomationRule, RuleExecutionLog } from '../models';

export const getRules = async (req: AuthRequest, res: Response) => {
    try {
        const { triggerPoint, isEnabled } = req.query;
        const where: any = {};
        if (triggerPoint) where.triggerPoint = triggerPoint;
        if (isEnabled !== undefined) where.isEnabled = isEnabled === 'true';

        const rules = await AutomationRule.findAll({
            where,
            order: [['priority', 'DESC'], ['createdAt', 'DESC']],
        });

        res.json({
            code: 0,
            data: rules,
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

export const getRule = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const rule = await AutomationRule.findByPk(id);

        if (!rule) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '规则不存在',
            });
        }

        res.json({
            code: 0,
            data: rule,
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

export const createRule = async (req: AuthRequest, res: Response) => {
    try {
        const rule = await AutomationRule.create({
            ...req.body,
            createdBy: req.user?.id,
        });

        res.status(201).json({
            code: 0,
            data: rule,
            message: '规则创建成功',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const updateRule = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const rule = await AutomationRule.findByPk(id);

        if (!rule) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '规则不存在',
            });
        }

        await rule.update(req.body);

        res.json({
            code: 0,
            data: rule,
            message: '规则更新成功',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const deleteRule = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const rule = await AutomationRule.findByPk(id);

        if (!rule) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '规则不存在',
            });
        }

        await rule.destroy();

        res.json({
            code: 0,
            data: null,
            message: '规则删除成功',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const getExecutionLogs = async (req: AuthRequest, res: Response) => {
    try {
        const { ruleId, ticketId, page = 1, pageSize = 20 } = req.query;
        const where: any = {};
        if (ruleId) where.ruleId = ruleId;
        if (ticketId) where.ticketId = ticketId;

        const { count, rows } = await RuleExecutionLog.findAndCountAll({
            where,
            order: [['executedAt', 'DESC']],
            limit: Number(pageSize),
            offset: (Number(page) - 1) * Number(pageSize),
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
