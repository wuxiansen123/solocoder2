import { Router } from 'express';
import {
    getCustomerSummary,
    calculateCustomerTags,
    getCustomers,
    createCustomer,
} from '../controllers/customerController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/', getCustomers);
router.post('/', createCustomer);
router.get('/:email/summary', getCustomerSummary);
router.post('/:email/calculate-tags', calculateCustomerTags);

export default router;
