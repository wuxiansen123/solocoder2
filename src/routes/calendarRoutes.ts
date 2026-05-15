import { Router } from 'express';
import {
  createBlackoutHandler,
  updateBlackoutHandler,
  deleteBlackoutHandler,
  getBlackoutHandler,
  listBlackoutsHandler,
  getCalendarEventsHandler,
} from '../controllers/calendarController';
import { authenticate, extractTenant } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(extractTenant);

router.get('/events', getCalendarEventsHandler);
router.post('/blackouts', createBlackoutHandler);
router.get('/blackouts', listBlackoutsHandler);
router.get('/blackouts/:id', getBlackoutHandler);
router.put('/blackouts/:id', updateBlackoutHandler);
router.delete('/blackouts/:id', deleteBlackoutHandler);

export default router;
