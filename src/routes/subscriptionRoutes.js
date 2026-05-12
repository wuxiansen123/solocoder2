const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscriptionController');
const { authMiddleware, requireAdmin, requireFinance } = require('../middleware');

router.get('/plans', subscriptionController.getAllPlans);
router.get('/plans/:planId', subscriptionController.getPlanById);

router.post('/plans', authMiddleware, requireAdmin, subscriptionController.createPlan);
router.put('/plans/:planId', authMiddleware, requireAdmin, subscriptionController.updatePlan);
router.delete('/plans/:planId', authMiddleware, requireAdmin, subscriptionController.deletePlan);

router.get('/me/active', authMiddleware, subscriptionController.getActiveSubscription);
router.get('/me', authMiddleware, subscriptionController.getUserSubscriptions);
router.post('/me', authMiddleware, subscriptionController.createSubscription);

router.get('/:subscriptionId', authMiddleware, subscriptionController.getSubscriptionById);
router.post('/:subscriptionId/cancel', authMiddleware, subscriptionController.cancelSubscription);
router.post('/:subscriptionId/change', authMiddleware, subscriptionController.changeSubscriptionPlan);
router.get('/:subscriptionId/changes', authMiddleware, subscriptionController.getSubscriptionChanges);

module.exports = router;
