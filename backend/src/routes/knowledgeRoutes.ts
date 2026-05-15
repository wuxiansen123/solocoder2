import { Router } from 'express';
import {
  searchArticles,
  getArticle,
  createArticle,
  updateArticle,
  getCategories,
  submitFeedback,
} from '../controllers/knowledgeController';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.get('/search', searchArticles);
router.get('/categories', getCategories);
router.get('/:id', getArticle);
router.post('/', authenticate, requireRole('admin', 'knowledge_admin'), createArticle);
router.put('/:id', authenticate, requireRole('admin', 'knowledge_admin'), updateArticle);
router.post('/:id/feedback', authenticate, submitFeedback);

export default router;
