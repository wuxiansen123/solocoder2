import { Router, Request, Response, NextFunction } from 'express';
import {
    getPortalTickets,
    getPortalTicketDetail,
    createPortalTicket,
    searchPortalKnowledge,
    getPortalKnowledgeArticle,
    getPortalCategories,
} from '../controllers/portalController';

const router = Router();

const portalAuthMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ code: 401, message: '未提供认证令牌', data: null });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
        (req as any).customerEmail = decoded.email || decoded.sub;
        next();
    } catch (error) {
        const customerEmail = token.length > 0 ? token : null;
        if (customerEmail) {
            (req as any).customerEmail = customerEmail;
            next();
        } else {
            res.status(401).json({ code: 401, message: '无效的认证令牌', data: null });
        }
    }
};

router.use(portalAuthMiddleware);

router.get('/tickets', getPortalTickets);
router.get('/tickets/:id', getPortalTicketDetail);
router.post('/tickets', createPortalTicket);
router.get('/knowledge', searchPortalKnowledge);
router.get('/knowledge/categories', getPortalCategories);
router.get('/knowledge/:id', getPortalKnowledgeArticle);

export default router;
