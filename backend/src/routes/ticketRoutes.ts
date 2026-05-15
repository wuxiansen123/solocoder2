import { Router } from 'express';
import {
  createTicketHandler,
  getTicketsHandler,
  getTicketHandler,
  updateTicketStatusHandler,
  assignTicketHandler,
  addReplyHandler,
} from '../controllers/ticketController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.post('/', authenticate, createTicketHandler);
router.get('/', authenticate, getTicketsHandler);
router.get('/:id', authenticate, getTicketHandler);
router.put('/:id/status', authenticate, updateTicketStatusHandler);
router.put('/:id/assign', authenticate, assignTicketHandler);
router.post('/:id/replies', authenticate, addReplyHandler);

export default router;
