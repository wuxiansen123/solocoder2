const notificationService = require('../services/notificationService');
const emailService = require('../services/emailService');
const fileService = require('../services/fileService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getMyNotifications = async (req, res, next) => {
  try {
    const { page, limit, isRead, type } = req.query;

    const result = await notificationService.getUserNotifications(req.user.id, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      isRead: isRead !== undefined ? isRead === 'true' : undefined,
      type,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get notifications error:', error);
    next(error);
  }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    const result = await notificationService.markNotificationRead(
      notificationId,
      req.user.id
    );
    successResponse(res, { notification: result });
  } catch (error) {
    logger.error('Mark notification read error:', error);
    next(error);
  }
};

const markAllNotificationsRead = async (req, res, next) => {
  try {
    const result = await notificationService.markAllNotificationsRead(req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Mark all notifications read error:', error);
    next(error);
  }
};

const deleteNotification = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    const result = await notificationService.deleteNotification(
      notificationId,
      req.user.id
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete notification error:', error);
    next(error);
  }
};

const getFormFiles = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const {
      page,
      limit,
      startDate,
      endDate,
      fileType,
      search,
      fieldId,
    } = req.query;

    const result = await fileService.getFormFiles(formId, req.user.id, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      startDate,
      endDate,
      fileType,
      search,
      fieldId,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get form files error:', error);
    next(error);
  }
};

const getTeamFiles = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const {
      page,
      limit,
      formId,
      startDate,
      endDate,
      fileType,
      search,
    } = req.query;

    const result = await fileService.getTeamFiles(teamId, req.user.id, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      formId,
      startDate,
      endDate,
      fileType,
      search,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get team files error:', error);
    next(error);
  }
};

const getFile = async (req, res, next) => {
  try {
    const { fileId } = req.params;
    const file = await fileService.getFile(fileId, req.user.id);
    successResponse(res, { file });
  } catch (error) {
    logger.error('Get file error:', error);
    next(error);
  }
};

const deleteFile = async (req, res, next) => {
  try {
    const { fileId } = req.params;
    const result = await fileService.deleteFile(fileId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete file error:', error);
    next(error);
  }
};

const deleteFiles = async (req, res, next) => {
  try {
    const { fileIds } = req.body;
    const result = await fileService.deleteFiles(fileIds, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete files error:', error);
    next(error);
  }
};

const getFileStats = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const stats = await fileService.getFileStats(formId, req.user.id);
    successResponse(res, { stats });
  } catch (error) {
    logger.error('Get file stats error:', error);
    next(error);
  }
};

const getEmailLogs = async (req, res, next) => {
  try {
    const { formId, submissionId, status, page, limit } = req.query;

    const result = await emailService.getEmailLogs({
      formId,
      submissionId,
      status,
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get email logs error:', error);
    next(error);
  }
};

module.exports = {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  getFormFiles,
  getTeamFiles,
  getFile,
  deleteFile,
  deleteFiles,
  getFileStats,
  getEmailLogs,
};
