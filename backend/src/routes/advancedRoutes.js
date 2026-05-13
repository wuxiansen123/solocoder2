const express = require('express');
const { authMiddleware } = require('../middleware');
const advancedController = require('../controllers/advancedController');

const router = express.Router();

router.use(authMiddleware);

router.get('/notifications', advancedController.getMyNotifications);
router.put('/notifications/read-all', advancedController.markAllNotificationsRead);
router.put('/notifications/:notificationId/read', advancedController.markNotificationRead);
router.delete('/notifications/:notificationId', advancedController.deleteNotification);

router.get('/files/teams/:teamId', advancedController.getTeamFiles);
router.get('/files/forms/:formId', advancedController.getFormFiles);
router.get('/files/forms/:formId/stats', advancedController.getFileStats);
router.get('/files/:fileId', advancedController.getFile);
router.delete('/files/:fileId', advancedController.deleteFile);
router.post('/files/batch-delete', advancedController.deleteFiles);

router.get('/email-logs', advancedController.getEmailLogs);

module.exports = router;
