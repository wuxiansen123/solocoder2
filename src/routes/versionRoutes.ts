import { Router } from 'express';
import {
  createTaskVersionHandler,
  getTaskVersionsHandler,
  getTaskVersionHandler,
  archiveTaskVersionHandler,
  releaseVersionHandler,
  createCanaryConfigHandler,
  updateCanaryWeightHandler,
  rollbackCanaryHandler,
  getCanaryStatusHandler,
  compareVersionsHandler,
} from '../controllers/versionController';
import { authenticate, extractTenant } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(extractTenant);

router.post('/:id/versions', createTaskVersionHandler);
router.get('/:id/versions', getTaskVersionsHandler);
router.get('/:id/versions/:versionId', getTaskVersionHandler);
router.delete('/:id/versions/:versionId/archive', archiveTaskVersionHandler);
router.post('/:id/versions/:versionId/release', releaseVersionHandler);

router.post('/:id/canary', createCanaryConfigHandler);
router.get('/:id/canary/status', getCanaryStatusHandler);
router.put('/canary/:configId/weight', updateCanaryWeightHandler);
router.post('/canary/:configId/rollback', rollbackCanaryHandler);

router.get('/:id/versions/compare', compareVersionsHandler);

export default router;
