const express = require('express');
const { authenticateToken, optionalAuth } = require('../middleware');
const shareController = require('../controllers/shareController');

const router = express.Router();

router.post('/access/:shareToken', optionalAuth, shareController.accessShare);

router.use(authenticateToken);

router.post('/dashboard/:dashboardId', shareController.createShare);
router.get('/dashboard/:dashboardId', shareController.getDashboardShares);
router.delete('/:shareId', shareController.revokeShare);

router.post('/permissions/:dashboardId', shareController.setPermission);
router.delete('/permissions/:dashboardId/:userId', shareController.removePermission);
router.get('/permissions/:dashboardId', shareController.getPermissions);

module.exports = router;
