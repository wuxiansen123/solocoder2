import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { recommendationService } from '../services/RecommendationService';
import { ReplyRecommendation } from '../models';

export const getRecommendations = async (req: AuthRequest, res: Response) => {
    try {
        const { ticketId } = req.params;
        const { limit = 3, minSimilarity = 0.3 } = req.query;

        const recommendations = await recommendationService.getRecommendations(
            ticketId,
            Number(limit),
            Number(minSimilarity)
        );

        res.json({
            code: 0,
            data: recommendations,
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

export const acceptRecommendation = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const recommendation = await recommendationService.acceptRecommendation(
            id,
            req.user!.id
        );

        if (!recommendation) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '推荐不存在',
            });
        }

        res.json({
            code: 0,
            data: recommendation,
            message: '推荐已接受',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const rejectRecommendation = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const recommendation = await recommendationService.rejectRecommendation(
            id,
            req.user!.id
        );

        if (!recommendation) {
            return res.status(404).json({
                code: 404,
                data: null,
                message: '推荐不存在',
            });
        }

        res.json({
            code: 0,
            data: recommendation,
            message: '推荐已拒绝',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const triggerVectorCalculation = async (_req: AuthRequest, res: Response) => {
    try {
        await recommendationService.calculateAllVectors();

        res.json({
            code: 0,
            data: null,
            message: '向量计算已触发',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};
