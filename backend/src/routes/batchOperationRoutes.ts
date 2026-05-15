import { Router } from 'express';
import {
    executeBatchOperation,
    getBatchOperationLogs,
    exportTickets,
} from '../controllers/batchOperationController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.post('/execute', executeBatchOperation);
router.get('/logs', getBatchOperationLogs);
router.post('/export', exportTickets);

export default router;
