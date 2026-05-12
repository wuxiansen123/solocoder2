const express = require('express');
const router = express.Router();
const upgradeRecommendationController = require('../controllers/upgradeRecommendationController');
const { authMiddleware, requireRole } = require('../middleware/auth');

router.post('/calculate', authMiddleware, upgradeRecommendationController.calculateTierChange);
router.get('/recommendations', authMiddleware, upgradeRecommendationController.getRecommendations);

router.post('/recommendations/:recommendationId/display', authMiddleware, upgradeRecommendationController.trackRecommendationDisplay);
router.post('/recommendations/:recommendationId/click', authMiddleware, upgradeRecommendationController.trackRecommendationClick);
router.post('/recommendations/:recommendationId/accept', authMiddleware, upgradeRecommendationController.acceptRecommendation);

router.get('/stats/:tierId', authMiddleware, requireRole('admin', 'finance'), upgradeRecommendationController.getRecommendationStats);

module.exports = router;
