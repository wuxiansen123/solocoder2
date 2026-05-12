const { Op } = require('sequelize');
const { Notification, NotificationTemplate, User, ProjectActivity } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const notificationService = {
  async createNotification(userId, type, title, content, data = {}, channel = 'system') {
    const notification = await Notification.create({
      user_id: userId,
      type,
      title,
      content,
      data,
      channel
    });

    logger.info(`创建通知成功: userId=${userId}, type=${type}`);
    return notification;
  },

  async getUserNotifications(userId, options = {}) {
    const { page = 1, limit = 20, unreadOnly = false } = options;
    
    const offset = (page - 1) * limit;
    const where = { user_id: userId };

    if (unreadOnly) {
      where.is_read = false;
    }

    const { count, rows } = await Notification.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    const unreadCount = await Notification.count({
      where: { user_id: userId, is_read: false }
    });

    return {
      notifications: rows.map(n => this.formatNotification(n)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      },
      unreadCount
    };
  },

  async getNotificationById(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId }
    });

    if (!notification) {
      throw new AppError('通知不存在', 404, 'NOTIFICATION_NOT_FOUND');
    }

    return this.formatNotification(notification);
  },

  async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId }
    });

    if (!notification) {
      throw new AppError('通知不存在', 404, 'NOTIFICATION_NOT_FOUND');
    }

    if (!notification.is_read) {
      await notification.update({
        is_read: true,
        read_at: new Date()
      });
    }

    return this.formatNotification(notification);
  },

  async markAllAsRead(userId) {
    const result = await Notification.update(
      { is_read: true, read_at: new Date() },
      { where: { user_id: userId, is_read: false } }
    );

    logger.info(`标记所有通知已读: userId=${userId}, count=${result[0]}`);
    return { markedCount: result[0] };
  },

  async deleteNotification(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId }
    });

    if (!notification) {
      throw new AppError('通知不存在', 404, 'NOTIFICATION_NOT_FOUND');
    }

    await notification.destroy();
    return { success: true };
  },

  async deleteAllRead(userId) {
    const result = await Notification.destroy({
      where: { user_id: userId, is_read: true }
    });

    logger.info(`删除已读通知: userId=${userId}, count=${result}`);
    return { deletedCount: result };
  },

  async getUnreadCount(userId) {
    const count = await Notification.count({
      where: { user_id: userId, is_read: false }
    });
    return { count };
  },

  async getProjectActivities(projectId, userId, options = {}) {
    const { page = 1, limit = 50, actionType } = options;
    
    const offset = (page - 1) * limit;
    const where = { project_id: projectId };

    if (actionType) {
      where.action = actionType;
    }

    const { count, rows } = await ProjectActivity.findAndCountAll({
      where,
      include: [
        { model: require('../models').User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url'] }
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      activities: rows.map(a => this.formatActivity(a)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async createActivity(projectId, userId, action, data = {}) {
    const { targetType, targetId, oldValues, newValues, details, metadata } = data;

    const activity = await ProjectActivity.create({
      project_id: projectId,
      user_id: userId,
      action,
      target_type: targetType,
      target_id: targetId,
      old_values: oldValues,
      new_values: newValues,
      details,
      metadata
    });

    return activity;
  },

  async processNotification(message) {
    const { type, userId, title, content, data } = message;
    
    if (!userId || !type) {
      logger.warn('无效的通知消息:', message);
      return false;
    }

    try {
      await this.createNotification(userId, type, title, content, data);
      return true;
    } catch (error) {
      logger.error('处理通知失败:', error);
      return false;
    }
  },

  formatNotification(notification) {
    const json = notification.toJSON ? notification.toJSON() : notification;
    return {
      id: json.id,
      type: json.type,
      title: json.title,
      content: json.content,
      data: json.data,
      isRead: json.is_read,
      readAt: json.read_at,
      channel: json.channel,
      createdAt: json.created_at
    };
  },

  formatActivity(activity) {
    const json = activity.toJSON ? activity.toJSON() : activity;
    return {
      id: json.id,
      action: json.action,
      targetType: json.target_type,
      targetId: json.target_id,
      oldValues: json.old_values,
      newValues: json.new_values,
      details: json.details,
      metadata: json.metadata,
      userId: json.user_id,
      createdAt: json.created_at,
      user: json.user ? {
        id: json.user.id,
        name: json.user.name,
        email: json.user.email,
        avatarUrl: json.user.avatar_url
      } : null
    };
  }
};

module.exports = notificationService;
