const express = require('express');
const router = express.Router();
const couponController = require('../controllers/couponController');
const { authMiddleware, requireRole } = require('../middleware/auth');

router.get('/templates', couponController.getAllTemplates);
router.get('/templates/:templateId', couponController.getTemplateById);
router.post('/templates', authMiddleware, requireRole('admin', 'finance'), couponController.createTemplate);
router.put('/templates/:templateId', authMiddleware, requireRole('admin', 'finance'), couponController.updateTemplate);
router.delete('/templates/:templateId', authMiddleware, requireRole('admin'), couponController.deleteTemplate);
router.get('/templates/:templateId/stats', authMiddleware, requireRole('admin', 'finance'), couponController.getCouponStats);

router.post('/issue', authMiddleware, couponController.issueCoupon);
router.post('/bulk-issue', authMiddleware, requireRole('admin', 'finance'), couponController.bulkIssueCoupons);

router.post('/redeem', authMiddleware, couponController.redeemCoupon);

router.get('/me', authMiddleware, couponController.getUserCoupons);
router.get('/me/:couponId', authMiddleware, couponController.getUserCouponById);

router.put('/:couponId/revoke', authMiddleware, requireRole('admin'), couponController.revokeCoupon);

module.exports = router;
