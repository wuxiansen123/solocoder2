const express = require('express');
const router = express.Router();
const membershipTierController = require('../controllers/membershipTierController');
const { authMiddleware, requireAdmin } = require('../middleware');

router.get('/', membershipTierController.getAllTiers);
router.get('/stats', authMiddleware, requireAdmin, membershipTierController.getTierStats);
router.get('/:tierId', membershipTierController.getTierById);
router.get('/:tierId/members', authMiddleware, requireAdmin, membershipTierController.getTierMembers);

router.post('/', authMiddleware, requireAdmin, membershipTierController.createTier);
router.put('/:tierId', authMiddleware, requireAdmin, membershipTierController.updateTier);
router.delete('/:tierId', authMiddleware, requireAdmin, membershipTierController.deleteTier);

module.exports = router;
