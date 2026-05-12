const express = require('express');
const router = express.Router();
const PermissionController = require('../controllers/permissionController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/task/:taskId', PermissionController.getTaskPermissions);
router.get('/task/:taskId/check/:permission', PermissionController.checkTaskPermission);
router.post('/task/:taskId', PermissionController.setTaskPermission);
router.delete('/task/:taskId/:targetUserId', PermissionController.removeTaskPermission);

router.get('/task/:taskId/followers', PermissionController.getTaskFollowers);
router.post('/task/:taskId/followers', PermissionController.addFollower);
router.delete('/task/:taskId/followers/:targetUserId', PermissionController.removeFollower);

router.get('/fields', PermissionController.getFieldPermissions);
router.get('/fields/check', PermissionController.checkFieldPermission);
router.post('/fields', PermissionController.setFieldPermission);

router.get('/audit', PermissionController.getAuditLogs);
router.get('/audit/:logId', PermissionController.getAuditLogDetail);

module.exports = router;
