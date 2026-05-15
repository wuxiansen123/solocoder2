import { Router } from 'express';
import {
  createTenantHandler,
  updateTenantQuotaHandler,
  getTenantStatsHandler,
  listTenantsHandler,
  getTenantHandler,
} from '../controllers/tenantController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.post('/', authorize('super_admin'), createTenantHandler);
router.get('/', authorize('super_admin'), listTenantsHandler);
router.get('/:id', authorize('super_admin'), getTenantHandler);
router.put('/:id/quotas', authorize('super_admin'), updateTenantQuotaHandler);
router.get('/:id/stats', getTenantStatsHandler);

export default router;
