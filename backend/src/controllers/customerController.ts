import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { customerTagService } from '../services/CustomerTagService';
import { Customer } from '../models';

export const getCustomerSummary = async (req: AuthRequest, res: Response) => {
    try {
        const { email } = req.params;
        const summary = await customerTagService.getCustomerSummary(email);

        res.json({
            code: 0,
            data: summary,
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

export const calculateCustomerTags = async (req: AuthRequest, res: Response) => {
    try {
        const { email } = req.params;
        await customerTagService.calculateTagsForCustomer(email);

        res.json({
            code: 0,
            data: null,
            message: '标签计算完成',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const getCustomers = async (req: AuthRequest, res: Response) => {
    try {
        const { page = 1, pageSize = 20, search } = req.query;
        const where: any = {};

        if (search) {
            where[require('sequelize').Op.or] = [
                { email: { [require('sequelize').Op.like]: `%${search}%` } },
                { name: { [require('sequelize').Op.like]: `%${search}%` } },
            ];
        }

        const { count, rows } = await Customer.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit: Number(pageSize),
            offset: (Number(page) - 1) * Number(pageSize),
        });

        res.json({
            code: 0,
            data: {
                customers: rows,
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

export const createCustomer = async (req: AuthRequest, res: Response) => {
    try {
        const customer = await Customer.create(req.body);

        res.status(201).json({
            code: 0,
            data: customer,
            message: '客户创建成功',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};
