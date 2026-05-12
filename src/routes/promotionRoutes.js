const express = require('express');
const router = express.Router();
const promotionController = require('../controllers/promotionController');
const { authMiddleware, requireRole } = require('../middleware/auth');

router.get('/', authMiddleware, requireRole('admin', 'finance'), promotionController.getAllPromotions);
router.get('/active', authMiddleware, promotionController.getActivePromotions);
router.get('/:promotionId', authMiddleware, promotionController.getPromotionById);

router.post('/', authMiddleware, requireRole('admin', 'finance'), promotionController.createPromotion);
router.put('/:promotionId', authMiddleware, requireRole('admin', 'finance'), promotionController.updatePromotion);

router.post('/:promotionId/start', authMiddleware, requireRole('admin'), promotionController.startPromotion);
router.post('/:promotionId/pause', authMiddleware, requireRole('admin'), promotionController.pausePromotion);
router.post('/:promotionId/resume', authMiddleware, requireRole('admin'), promotionController.resumePromotion);
router.post('/:promotionId/end', authMiddleware, requireRole('admin'), promotionController.endPromotion);

router.post('/apply', authMiddleware, promotionController.applyPromotion);

router.get('/:promotionId/analytics', authMiddleware, requireRole('admin', 'finance'), promotionController.getPromotionAnalytics);

module.exports = router;
