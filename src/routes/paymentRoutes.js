const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authMiddleware, requireAdmin } = require('../middleware');

router.post('/intent', authMiddleware, paymentController.createPaymentIntent);
router.post('/webhook/stripe', express.raw({ type: 'application/json' }), paymentController.handleStripeWebhook);
router.get('/me', authMiddleware, paymentController.getUserPayments);
router.get('/:paymentId', authMiddleware, paymentController.getPaymentById);

module.exports = router;
