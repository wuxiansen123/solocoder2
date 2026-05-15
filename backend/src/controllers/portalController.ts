import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Ticket, TicketActivity, KnowledgeArticle, KnowledgeCategory } from '../models';
import { generateTicketNumber } from '../services/ticketService';
import { knowledgeSearchService } from '../services/knowledgeSearchService';

export const getPortalTickets = async (req: Request, res: Response) => {
    try {
        const customerEmail = (req as any).customerEmail;
        const { page = 1, pageSize = 20, status } = req.query;

        const where: any = { customerEmail };
        if (status) where.status = status;

        const { count, rows } = await Ticket.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit: Number(pageSize),
            offset: (Number(page) - 1) * Number(pageSize),
            attributes: [
                'id',
                'ticketNumber',
                'title',
                'description',
                'status',
                'priority',
                'createdAt',
                'updatedAt',
            ],
        });

        res.json({
            code: 0,
            data: {
                tickets: rows,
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

export const getPortalTicketDetail = async (req: Request, res: Response) => {
    try {
        const customerEmail = (req as any).customerEmail;
        const { id } = req.params;

        const ticket = await Ticket.findOne({
            where: { id, customerEmail },
            include: [
                {
                    model: TicketActivity,
                    as: 'activities',
                    order: [['createdAt', 'ASC']],
                    where: {
                        activityType: { [Op.in]: ['reply_added', 'status_changed'] },
                    },
                    required: false,
                },
            ],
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
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const createPortalTicket = async (req: Request, res: Response) => {
    try {
        const customerEmail = (req as any).customerEmail;
        const { title, description, categoryId, customerName } = req.body;

        const ticketNumber = await generateTicketNumber();

        const ticket = await Ticket.create({
            ticketNumber,
            title,
            description,
            categoryId,
            customerName,
            customerEmail,
            sourceChannel: 'portal',
            status: 'new',
            priority: 'medium',
        });

        await TicketActivity.create({
            ticketId: ticket.id,
            activityType: 'created',
            description: '客户通过门户提交工单',
        });

        res.status(201).json({
            code: 0,
            data: ticket,
            message: '工单创建成功',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const searchPortalKnowledge = async (req: Request, res: Response) => {
    try {
        const { q, categoryId, page = 1, pageSize = 20 } = req.query;

        let articles: KnowledgeArticle[];

        if (q && typeof q === 'string') {
            // 使用新的中文搜索服务
            articles = await knowledgeSearchService.search(q, Number(pageSize) * 2);

            // 按分类过滤
            if (categoryId) {
                articles = articles.filter((a) => a.categoryId === categoryId);
            }
        } else {
            // 无搜索词时返回所有已发布文章
            articles = await KnowledgeArticle.findAll({
                where: {
                    status: 'published',
                    ...(categoryId ? { categoryId } : {}),
                },
                order: [['updatedAt', 'DESC']],
                limit: Number(pageSize),
                attributes: ['id', 'title', 'content', 'viewCount', 'createdAt', 'categoryId'],
            });
        }

        // 手动分页
        const startIndex = (Number(page) - 1) * Number(pageSize);
        const paginatedArticles = articles.slice(startIndex, startIndex + Number(pageSize));

        // 加载关联数据并生成摘要
        const articlesWithDetails = await Promise.all(
            paginatedArticles.map(async (article) => {
                const fullArticle = await KnowledgeArticle.findByPk(article.id, {
                    attributes: ['id', 'title', 'content', 'viewCount', 'createdAt', 'categoryId'],
                    include: [{ model: KnowledgeCategory, as: 'category', attributes: ['name'] }],
                });

                if (!fullArticle) return null;

                const content = fullArticle.content;
                const summary = content.length > 200 ? content.substring(0, 200) + '...' : content;

                return { ...fullArticle.toJSON(), summary };
            })
        );

        res.json({
            code: 0,
            data: {
                articles: articlesWithDetails.filter(Boolean),
                total: articles.length,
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

export const getPortalKnowledgeArticle = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const article = await KnowledgeArticle.findOne({
            where: { id, status: 'published' },
            include: [{ model: KnowledgeCategory, as: 'category', attributes: ['name'] }],
        });

        if (!article) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '文章不存在',
            });
        }

        article.viewCount += 1;
        await article.save();

        res.json({
            code: 0,
            data: article,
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

export const getPortalCategories = async (_req: Request, res: Response) => {
    try {
        const categories = await KnowledgeCategory.findAll({
            where: { isActive: true },
            order: [['sortOrder', 'ASC']],
        });

        res.json({
            code: 0,
            data: categories,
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
