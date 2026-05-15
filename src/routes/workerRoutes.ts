import { Router } from 'express';
import { registerWorkerHandler, heartbeatHandler } from '../controllers/workerController';

const router = Router();

router.post('/register', registerWorkerHandler);
router.post('/:id/heartbeat', heartbeatHandler);

export default router;
