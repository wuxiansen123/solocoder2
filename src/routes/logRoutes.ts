import { Router } from 'express';
import { getTaskLogs, listLogs, reportExecutionLog } from '../controllers/logController';

const router = Router();

router.get('/', listLogs);
router.post('/report', reportExecutionLog);
router.get('/task/:id', getTaskLogs);

export default router;
