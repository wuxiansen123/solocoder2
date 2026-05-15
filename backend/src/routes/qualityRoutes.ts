import { Router } from 'express';
import {
    assessTicketQuality,
    getQualityReport,
} from '../controllers/qualityController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.post('/ticket/:ticketId', assessTicketQuality);
router.get('/report', getQualityReport);

export default router;
