import { Router } from 'express';
import { login, createUser, listUsers } from '../controllers/authController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.post('/login', login);
router.post('/users', authenticate, authorize('admin'), createUser);
router.get('/users', authenticate, authorize('admin'), listUsers);

export default router;
