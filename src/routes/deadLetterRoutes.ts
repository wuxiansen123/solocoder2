import { Router } from 'express';
import { listDeadLetterTasks, retryDeadLetterTask, deleteDeadLetterTask } from '../controllers/deadLetterController';

const router = Router();

router.get('/', listDeadLetterTasks);
router.post('/:id/retry', retryDeadLetterTask);
router.delete('/:id', deleteDeadLetterTask);

export default router;
