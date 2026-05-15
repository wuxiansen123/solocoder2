import { Router } from 'express';
import {
  getDashboardStats,
  getTicketTrend,
  getAgentPerformance,
} from '../controllers/reportController';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.get('/dashboard', authenticate, getDashboardStats);
router.get('/ticket-trend', authenticate, getTicketTrend);
router.get('/agent-performance', authenticate, requireRole('admin', 'supervisor'), getAgentPerformance);

export default router;
