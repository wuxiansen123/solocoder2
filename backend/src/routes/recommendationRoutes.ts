import { Router } from 'express';
import {
    getRecommendations,
    acceptRecommendation,
    rejectRecommendation,
    triggerVectorCalculation,
} from '../controllers/recommendationController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/ticket/:ticketId', getRecommendations);
router.put('/:id/accept', acceptRecommendation);
router.put('/:id/reject', rejectRecommendation);
router.post('/calculate-vectors', triggerVectorCalculation);

export default router;
