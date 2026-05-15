import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { qualityAssessmentService } from '../services/QualityAssessmentService';

export const assessTicketQuality = async (req: AuthRequest, res: Response) => {
    try {
        const { ticketId } = req.params;
        const result = await qualityAssessmentService.assessTicket(ticketId);

        res.json({
            code: 0,
            data: result,
            message: '质量评估完成',
        });
    } catch (error: any) {
        res.status(500).json({
            code: 500,
            data: null,
            message: error.message,
        });
    }
};

export const getQualityReport = async (req: AuthRequest, res: Response) => {
    try {
        const { startDate, endDate, agentId } = req.query;

        const start = startDate ? new Date(startDate as string) : undefined;
        const end = endDate ? new Date(endDate as string) : undefined;

        const report = await qualityAssessmentService.getAgentPerformanceReport(
            start,
            end,
            agentId as string
        );

        res.json({
            code: 0,
            data: report,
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
