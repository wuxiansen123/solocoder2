const express = require('express');
const authMiddleware = require('../middleware/auth');
const reportController = require('../controllers/reportController');

const router = express.Router();

router.get('/subscriptions', authMiddleware.authenticate, reportController.listSubscriptions);
router.get('/subscriptions/:id', authMiddleware.authenticate, reportController.getSubscription);
router.post('/subscriptions', authMiddleware.authenticate, reportController.createSubscription);
router.put('/subscriptions/:id', authMiddleware.authenticate, reportController.updateSubscription);
router.delete('/subscriptions/:id', authMiddleware.authenticate, reportController.deleteSubscription);
router.post('/subscriptions/:id/execute', authMiddleware.authenticate, reportController.executeSubscriptionNow);

router.get('/history', authMiddleware.authenticate, reportController.listReportHistory);
router.get('/history/:id/download', authMiddleware.authenticate, reportController.downloadReport);

router.post('/export/:dashboardId', authMiddleware.authenticate, reportController.exportDashboardNow);

module.exports = router;
