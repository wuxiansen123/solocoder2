import { Router } from 'express';
import {
  createAlertRuleHandler,
  updateAlertRuleHandler,
  deleteAlertRuleHandler,
  getAlertRuleHandler,
  listAlertRulesHandler,
  listAlertHistoryHandler,
  acknowledgeAlertHandler,
  getDashboardStatsHandler,
} from '../controllers/alertController';
import { authenticate, extractTenant } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(extractTenant);

router.get('/dashboard', getDashboardStatsHandler);
router.post('/rules', createAlertRuleHandler);
router.get('/rules', listAlertRulesHandler);
router.get('/rules/:id', getAlertRuleHandler);
router.put('/rules/:id', updateAlertRuleHandler);
router.delete('/rules/:id', deleteAlertRuleHandler);

router.get('/history', listAlertHistoryHandler);
router.post('/history/:id/acknowledge', acknowledgeAlertHandler);

export default router;
