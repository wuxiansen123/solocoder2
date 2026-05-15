import { Router } from 'express';
import {
    getRules,
    getRule,
    createRule,
    updateRule,
    deleteRule,
    getExecutionLogs,
} from '../controllers/automationController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/', getRules);
router.get('/logs', getExecutionLogs);
router.get('/:id', getRule);
router.post('/', createRule);
router.put('/:id', updateRule);
router.delete('/:id', deleteRule);

export default router;
