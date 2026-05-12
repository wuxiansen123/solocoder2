const notificationService = require('../services/notificationService');
const { catchAsync } = require('../middleware/errorHandler');

const notificationController = {
  getNotifications: catchAsync(async (req, res) => {
    const { page = 1, limit = 20, unreadOnly = false } = req.query;
    
    const result = await notificationService.getUserNotifications(req.user.id, {
      page: parseInt(page),
      limit: parseInt(limit),
      unreadOnly: unreadOnly === 'true'
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getNotificationById: catchAsync(async (req, res) => {
    const notification = await notificationService.getNotificationById(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: notification
    });
  }),

  markAsRead: catchAsync(async (req, res) => {
    const notification = await notificationService.markAsRead(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '通知已标记为已读',
      data: notification
    });
  }),

  markAllAsRead: catchAsync(async (req, res) => {
    const result = await notificationService.markAllAsRead(req.user.id);
    
    res.status(200).json({
      success: true,
      message: `已标记 ${result.markedCount} 条通知为已读`,
      data: result
    });
  }),

  deleteNotification: catchAsync(async (req, res) => {
    const result = await notificationService.deleteNotification(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '通知已删除',
      data: result
    });
  }),

  deleteAllRead: catchAsync(async (req, res) => {
    const result = await notificationService.deleteAllRead(req.user.id);
    
    res.status(200).json({
      success: true,
      message: `已删除 ${result.deletedCount} 条已读通知`,
      data: result
    });
  }),

  getUnreadCount: catchAsync(async (req, res) => {
    const result = await notificationService.getUnreadCount(req.user.id);
    
    res.status(200).json({
      success: true,
      data: result
    });
  })
};

module.exports = notificationController;
