import { Router } from 'express';
import {
  createExternalTicket,
  getExternalTicketStatus,
} from '../controllers/externalTicketController';

const router = Router();

router.post('/tickets', createExternalTicket);
router.get('/tickets/:ticketNumber/status', getExternalTicketStatus);

export default router;
