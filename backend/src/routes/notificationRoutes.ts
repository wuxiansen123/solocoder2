import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { optimizedNotificationController } from '../controllers/optimizedNotificationController';

const router = Router();

router.use(authenticate);

router.get('/', optimizedNotificationController.getNotifications.bind(optimizedNotificationController));
router.get('/grouped', optimizedNotificationController.getGroupedNotifications.bind(optimizedNotificationController));
router.get('/unread-count', optimizedNotificationController.getUnreadCount.bind(optimizedNotificationController));
router.put('/:notificationId/read', optimizedNotificationController.markAsRead.bind(optimizedNotificationController));
router.put('/read-all', optimizedNotificationController.markAllAsRead.bind(optimizedNotificationController));

export default router;
