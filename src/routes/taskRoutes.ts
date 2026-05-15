import { Router } from 'express';
import {
  createTaskHandler,
  updateTaskHandler,
  deleteTaskHandler,
  getTaskHandler,
  listTasksHandler,
} from '../controllers/taskController';
import { extractTenant } from '../middleware/auth';
import { checkTaskQuota } from '../middleware/quota';

const router = Router();

router.use(extractTenant);

router.post('/', checkTaskQuota, createTaskHandler);
router.put('/:id', updateTaskHandler);
router.delete('/:id', deleteTaskHandler);
router.get('/:id', getTaskHandler);
router.get('/', listTasksHandler);

export default router;
