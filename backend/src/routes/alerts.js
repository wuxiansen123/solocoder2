const express = require('express');
const authMiddleware = require('../middleware/auth');
const alertController = require('../controllers/alertController');

const router = express.Router();

router.get('/rules', authMiddleware.authenticate, alertController.listAlertRules);
router.get('/rules/:id', authMiddleware.authenticate, alertController.getAlertRule);
router.post('/rules', authMiddleware.authenticate, alertController.createAlertRule);
router.put('/rules/:id', authMiddleware.authenticate, alertController.updateAlertRule);
router.delete('/rules/:id', authMiddleware.authenticate, alertController.deleteAlertRule);
router.patch('/rules/:id/toggle', authMiddleware.authenticate, alertController.toggleAlertRule);

router.get('/events', authMiddleware.authenticate, alertController.listAlertEvents);
router.get('/events/:id', authMiddleware.authenticate, alertController.getAlertEvent);
router.patch('/events/:id/acknowledge', authMiddleware.authenticate, alertController.acknowledgeAlertEvent);
router.patch('/events/:id/resolve', authMiddleware.authenticate, alertController.resolveAlertEvent);

router.get('/stats', authMiddleware.authenticate, alertController.getAlertStats);

module.exports = router;
