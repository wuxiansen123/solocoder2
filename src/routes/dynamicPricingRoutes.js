const express = require('express');
const router = express.Router();
const dynamicPricingController = require('../controllers/dynamicPricingController');
const { authMiddleware, requireRole } = require('../middleware/auth');

router.get('/rules', authMiddleware, requireRole('admin', 'finance'), dynamicPricingController.getAllRules);
router.get('/rules/:ruleId', authMiddleware, requireRole('admin', 'finance'), dynamicPricingController.getRuleById);
router.post('/rules', authMiddleware, requireRole('admin', 'finance'), dynamicPricingController.createRule);
router.put('/rules/:ruleId', authMiddleware, requireRole('admin', 'finance'), dynamicPricingController.updateRule);
router.patch('/rules/:ruleId/status', authMiddleware, requireRole('admin'), dynamicPricingController.toggleRuleStatus);
router.delete('/rules/:ruleId', authMiddleware, requireRole('admin'), dynamicPricingController.deleteRule);

router.post('/calculate', authMiddleware, dynamicPricingController.calculatePrice);
router.post('/renewal/:subscriptionId', authMiddleware, dynamicPricingController.calculateRenewalPrice);

router.get('/long-term-discounts/:planId', authMiddleware, dynamicPricingController.getLongTermDiscountTiers);
router.get('/loyalty-info', authMiddleware, dynamicPricingController.getLoyaltyDiscountInfo);

router.post('/preview', authMiddleware, dynamicPricingController.getPricingPreview);
router.get('/stats', authMiddleware, requireRole('admin', 'finance'), dynamicPricingController.getPricingStats);

module.exports = router;
