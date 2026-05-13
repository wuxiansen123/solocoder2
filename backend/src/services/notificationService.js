const { Notification, User, TeamMember, Form } = require('../models');
const logger = require('../utils/logger');

const NOTIFICATION_TYPES = {
  SUBMISSION_NEW: 'submission.new',
  SUBMISSION_APPROVED: 'submission.approved',
  SUBMISSION_REJECTED: 'submission.rejected',
  APPROVAL_PENDING: 'approval.pending',
  APPROVAL_TRANSFERRED: 'approval.transferred',
  EXPORT_COMPLETED: 'export.completed',
  EXPORT_FAILED: 'export.failed',
  TEAM_INVITATION: 'team.invitation',
};

const createNotification = async (
  userId,
  type,
  title,
  content,
  metadata = {},
  options = {}
) => {
  try {
    const notification = await Notification.create({
      userId,
      type,
      title,
      content,
      metadata,
      relatedType: options.relatedType,
      relatedId: options.relatedId,
    });

    logger.info(`Notification created for user ${userId}: ${type}`);
    return notification;
  } catch (error) {
    logger.error('Failed to create notification:', error);
    return null;
  }
};

const createBulkNotifications = async (
  userIds,
  type,
  title,
  content,
  metadata = {},
  options = {}
) => {
  const notifications = [];

  for (const userId of userIds) {
    const notification = await createNotification(
      userId,
      type,
      title,
      content,
      metadata,
      options
    );
    if (notification) {
      notifications.push(notification);
    }
  }

  return notifications;
};

const getUserNotifications = async (userId, options = {}) => {
  const {
    page = 1,
    limit = 20,
    isRead,
    type,
  } = options;

  const offset = (page - 1) * limit;
  const whereClause = { userId };

  if (isRead !== undefined) {
    whereClause.isRead = isRead;
  }
  if (type) {
    whereClause.type = type;
  }

  const { count, rows } = await Notification.findAndCountAll({
    where: whereClause,
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  const unreadCount = await Notification.count({
    where: {
      userId,
      isRead: false,
    },
  });

  return {
    notifications: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
    unreadCount,
  };
};

const markNotificationRead = async (notificationId, userId) => {
  const notification = await Notification.findOne({
    where: {
      id: notificationId,
      userId,
    },
  });

  if (!notification) {
    return null;
  }

  await notification.update({
    isRead: true,
    readAt: new Date(),
  });

  return notification;
};

const markAllNotificationsRead = async (userId) => {
  const result = await Notification.update(
    {
      isRead: true,
      readAt: new Date(),
    },
    {
      where: {
        userId,
        isRead: false,
      },
    }
  );

  return { updated: result[0] };
};

const deleteNotification = async (notificationId, userId) => {
  const notification = await Notification.findOne({
    where: {
      id: notificationId,
      userId,
    },
  });

  if (!notification) {
    return null;
  }

  await notification.destroy();
  return { success: true };
};

const notifyFormCreator = async (form, submission, type, title, content) => {
  const userIds = [form.creatorId];

  const teamAdmins = await TeamMember.findAll({
    where: {
      teamId: form.teamId,
      role: 'admin',
    },
  });

  for (const admin of teamAdmins) {
    if (!userIds.includes(admin.userId) && admin.userId !== form.creatorId) {
      userIds.push(admin.userId);
    }
  }

  return createBulkNotifications(
    userIds,
    type,
    title,
    content,
    {
      formId: form.id,
      submissionId: submission.id,
    },
    {
      relatedType: 'submission',
      relatedId: submission.id,
    }
  );
};

const notifyApprovers = async (submission, approvers, form) => {
  const notifications = [];

  for (const approver of approvers) {
    const notification = await createNotification(
      approver.id,
      NOTIFICATION_TYPES.APPROVAL_PENDING,
      `您有一条待审批的提交 - ${form.title}`,
      `表单"${form.title}"有新的提交需要您审批。`,
      {
        formId: form.id,
        submissionId: submission.id,
        formTitle: form.title,
      },
      {
        relatedType: 'submission',
        relatedId: submission.id,
      }
    );
    if (notification) {
      notifications.push(notification);
    }
  }

  return notifications;
};

const notifySubmitter = async (submission, type, title, content, metadata = {}) => {
  if (!submission.submitterId) {
    return null;
  }

  return createNotification(
    submission.submitterId,
    type,
    title,
    content,
    {
      submissionId: submission.id,
      ...metadata,
    },
    {
      relatedType: 'submission',
      relatedId: submission.id,
    }
  );
};

module.exports = {
  NOTIFICATION_TYPES,
  createNotification,
  createBulkNotifications,
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  notifyFormCreator,
  notifyApprovers,
  notifySubmitter,
};
